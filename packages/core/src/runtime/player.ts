/**
 * The animation player (WBS 6.2.1; FR-63–FR-65, FR-73; ADR 004, D-096, D-098). Replays a
 * timeline precomputed at build time on its diagram's SVG. It does no routing or state
 * calculation of its own (FR-71).
 *
 * One step:
 * 1. `highlight` targets get the ring for the whole step.
 * 2. **Travel.** One pill per token, moved by the Web Animations API along its route's corner
 *    points, with linear easing and the keyframe offsets from the build. Every token in the
 *    step gets the same duration and the same `startTime` on `document.timeline`, so they all
 *    set off together and arrive together, whatever their route lengths (FR-65).
 * 3. **Arrival.** The pills go, the state after the step is written (badges and the text
 *    alternative), and each destination gets the arrival ring.
 * 4. **Hold.** An empty animation keeps the step's clock running for the hold, so pausing and
 *    the playback rate apply to it like the travel. Then the rings go.
 *
 * An empty step (no tokens) holds for travel plus hold (FR-60). Under reduced motion every step
 * does that, showing its new state at once (FR-69, WBS 6.2.5). Pausing pauses whichever phase
 * is running; `reset` cancels it and writes the start state at once (D-029).
 *
 * CSP-safe: elements are built with `createElementNS` and `textContent`; positions are
 * attributes or WAAPI keyframes, never inline styles (D-041). Element keys and values are
 * author text, read as data only: own keys, and `CSS.escape` in selectors.
 */
import type { TimelineData } from '../ast.js';
import { BADGE, badgeText, badgeWidth } from './badge.js';

type Snapshot = TimelineData['start'];
type TokenData = TimelineData['steps'][number]['tokens'][number];

const SVG_NS = 'http://www.w3.org/2000/svg';
/** The smallest token pill, in diagram units (design system: at least 36 × 20). */
const TOKEN = { minWidth: 36, height: 20 } as const;
const HIGHLIGHTED = 'dl-highlighted';
const ARRIVED = 'dl-arrived';

interface Timing {
  /** Travel time of every token in a step, in ms. */
  readonly travel: number;
  /** Hold after arrival, in ms. */
  readonly hold: number;
}

interface PlayerEvents {
  /** A step starts: its index (0-based) and caption. */
  readonly onStep?: (index: number, caption: string) => void;
  /** Anything a control shows has changed: position, playing or paused. */
  readonly onChange?: () => void;
}

/** Thrown out of a step when `reset` cancels it; never escapes the player. */
class Stopped extends Error {}

/** Parses and checks the `data-timeline` attribute; throws if it is not a v1 timeline. */
export function readTimeline(json: string | undefined): TimelineData {
  const data = JSON.parse(json ?? '') as unknown;
  if (
    typeof data !== 'object' ||
    data === null ||
    (data as { v?: unknown }).v !== 1 ||
    !Array.isArray((data as { steps?: unknown }).steps)
  ) {
    throw new Error('not a Dialect timeline (v1)');
  }
  return data as TimelineData;
}

export class Player {
  /** Steps completed. */
  private done = 0;
  /** Steps to have completed when the loop stops: the end for play, one more for step. */
  private target = 0;
  private looping = false;
  private paused = false;
  /** A step has started and not ended. */
  private inStep = false;
  /** Bumped by `stop`, so a cancelled loop cannot clear the state of the next one. */
  private generation = 0;
  /** Animations of the phase now running. */
  private running: Animation[] = [];
  /** Callers of `play()` waiting for playback to end, pause or reset (A5-08). */
  private waiting: (() => void)[] = [];
  /**
   * When the last phase ended exactly, on the document timeline: the next phase starts there, not
   * at the frame its predecessor's promise resolved in, so no step loses a frame per phase
   * (A5-02, FR-65). Null when playback did not run straight on (a new play, a pause, a step).
   */
  private next: number | null = null;
  /** Playback rate (FR-67): 0.5, 1 or 2. */
  private rate = 1;
  private readonly layer: SVGGElement;
  private readonly marked = new Set<Element>();

  constructor(
    private readonly svg: SVGSVGElement,
    /** The diagram's text alternative, whose values follow the badges. */
    private readonly words: Element | null,
    private readonly data: TimelineData,
    private readonly timing: Timing,
    private readonly events: PlayerEvents = {},
  ) {
    this.layer = document.createElementNS(SVG_NS, 'g');
    this.layer.setAttribute('class', 'dl-tokens');
    this.layer.setAttribute('aria-hidden', 'true');
    svg.append(this.layer);
  }

  /** Steps completed so far. */
  get position(): number {
    return this.done;
  }

  get length(): number {
    return this.data.steps.length;
  }

  /** The caption of step `n` (1-based); empty for 0, the start. */
  captionOf(n: number): string {
    return this.data.steps[n - 1]?.caption ?? '';
  }

  /** The step on show: the one running, else the last completed (0 before the first). */
  get current(): number {
    return this.inStep ? this.done + 1 : this.done;
  }

  /** Running now: not paused, not stopped between steps. */
  get isPlaying(): boolean {
    return this.looping && !this.paused;
  }

  /** Stopped partway through a step, which play or step forward will finish. */
  get isPaused(): boolean {
    return this.looping && this.paused;
  }

  /**
   * Plays the remaining steps, or resumes a paused step. After the last step, plays again from
   * the start (D-029). Resolves when playback ends, is paused or is reset.
   */
  play(): Promise<void> {
    this.target = this.length;
    if (this.resume() || this.looping) return this.settled();
    if (this.done >= this.length) this.reset();
    this.target = this.length;
    const settled = this.settled();
    void this.loop();
    return settled;
  }

  /** Resolves at the next end, pause or reset of playback. */
  private settled(): Promise<void> {
    return new Promise((resolve) => this.waiting.push(resolve));
  }

  private settle(): void {
    const waiting = this.waiting;
    this.waiting = [];
    for (const resolve of waiting) resolve();
  }

  /** Plays the next step only: finishes a paused step, or the running one, then stops. */
  stepForward(): Promise<void> {
    if (this.looping) {
      this.target = this.done + 1;
      this.resume();
      this.changed();
      return Promise.resolve();
    }
    if (this.done >= this.length) return Promise.resolve();
    this.target = this.done + 1;
    return this.loop();
  }

  /** Back to the state before the current step, or before the last one, at once (D-029). */
  stepBack(): void {
    const to = this.inStep ? this.done : Math.max(0, this.done - 1);
    this.stop();
    this.done = to;
    this.write(to === 0 ? this.data.start : (this.data.steps[to - 1]?.after ?? this.data.start));
    this.changed();
  }

  /** Pauses the running step where it is. */
  pause(): void {
    if (!this.looping || this.paused) return;
    this.paused = true;
    for (const a of this.running) if (a.playState === 'running') a.pause();
    this.changed();
    this.settle();
  }

  /**
   * Speed (WBS 6.2.7, FR-67): applies to the running phase at once, every animation together,
   * and to every phase after it.
   */
  setRate(rate: number): void {
    if (!(rate > 0)) return;
    this.rate = rate;
    for (const a of this.running) a.updatePlaybackRate(rate);
  }

  get speed(): number {
    return this.rate;
  }

  /** Stops whatever runs, leaving the drawing to another animation of the diagram (FR-61). */
  halt(): void {
    this.stop();
    this.changed();
  }

  /** Back to the start state at once, without playing (D-029). */
  reset(): void {
    this.stop();
    this.done = 0;
    this.write(this.data.start);
    this.changed();
  }

  private resume(): boolean {
    if (!this.paused) return false;
    this.paused = false;
    // Only what pause() stopped: play() on a finished animation would rewind it.
    for (const a of this.running) if (a.playState === 'paused') a.play();
    this.changed();
    return true;
  }

  private async loop(): Promise<void> {
    this.looping = true;
    this.next = null; // a new run starts now
    const generation = this.generation;
    this.changed();
    try {
      while (this.done < this.target) {
        this.inStep = true;
        this.changed();
        await this.runStep(this.done);
        this.inStep = false;
        this.done++;
        this.changed();
      }
    } catch (error) {
      if (!(error instanceof Stopped)) throw error;
    } finally {
      if (generation === this.generation) {
        this.looping = false;
        this.paused = false;
        this.inStep = false;
        this.changed();
      }
      this.settle();
    }
  }

  private changed(): void {
    this.events.onChange?.();
  }

  /** Cancels whatever runs: pills and rings go; the state stays as last written. */
  private stop(): void {
    const running = this.running;
    this.running = [];
    this.generation++;
    this.looping = false;
    this.paused = false;
    this.inStep = false;
    for (const a of running) a.cancel();
    this.layer.replaceChildren();
    this.unmark();
  }

  private async runStep(index: number): Promise<void> {
    const step = this.data.steps[index];
    if (!step) return;
    this.events.onStep?.(index, step.caption);
    this.mark(step.highlights, HIGHLIGHTED);

    // Reduced motion (FR-69): nothing travels. The new state and the rings show at once, and
    // the step still lasts travel plus hold, so captions keep their rhythm.
    if (reducedMotion()) {
      this.write(step.after);
      this.mark(
        step.tokens.map((t) => t.to),
        ARRIVED,
      );
      await this.phase([this.wait(this.timing.travel + this.timing.hold)]);
      this.unmark();
      return;
    }

    // Travel: one clock for every token (FR-65).
    const travel = step.tokens.filter((t) => t.points.length >= 2).map((t) => this.move(this.pill(t), t));
    await this.phase(travel.length ? travel : [this.wait(this.timing.travel)]);

    // Arrival: the new state, and the ring on each destination.
    this.layer.replaceChildren();
    this.write(step.after);
    this.mark(
      step.tokens.map((t) => t.to),
      ARRIVED,
    );

    if (this.timing.hold > 0) await this.phase([this.wait(this.timing.hold)]);
    this.unmark();
  }

  /** Starts `animations` together and waits for all of them; throws `Stopped` if cancelled. */
  private async phase(animations: Animation[]): Promise<void> {
    const now = toMs(document.timeline.currentTime);
    // Straight on from the last phase's exact end, if that was within a frame or two; else now.
    const start = now !== null && this.next !== null && now - this.next < CHAIN_MS ? this.next : now;
    for (const a of animations) {
      a.playbackRate = this.rate;
      if (start !== null) a.startTime = start;
      if (this.paused) a.pause();
    }
    this.running = animations;
    this.next = null;
    try {
      await Promise.all(animations.map((a) => a.finished));
    } catch {
      throw new Stopped();
    }
    if (this.running !== animations) throw new Stopped();
    // The exact end: start time plus the effect's length at the rate it finished at. A pause or a
    // change of speed moves the start time, so this still holds.
    const first = animations[0];
    const begun = toMs(first?.startTime ?? null);
    const end = Number(first?.effect?.getComputedTiming().endTime ?? NaN);
    this.next =
      first && begun !== null && Number.isFinite(end) && first.playbackRate > 0
        ? begun + end / first.playbackRate
        : null;
  }

  /** An animation that changes nothing and lasts `ms`: a pausable wait on the shared clock. */
  private wait(ms: number): Animation {
    return this.layer.animate([], { duration: ms });
  }

  private move(pill: SVGGElement, t: TokenData): Animation {
    const frames = t.points.map(([x, y], i) => ({
      transform: `translate(${x}px, ${y}px)`,
      offset: t.offsets[i] ?? i / (t.points.length - 1),
    }));
    return pill.animate(frames, {
      duration: this.timing.travel,
      easing: 'linear',
      fill: 'forwards',
    });
  }

  /** A labelled pill, centred on its origin, at the start of its route. */
  private pill(t: TokenData): SVGGElement {
    const shown = badgeText(t.label, BADGE.maxWidth);
    const width = Math.max(TOKEN.minWidth, badgeWidth(shown));
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', t.k === 's' ? 'dl-token dl-token-signal' : 'dl-token');
    const [x, y] = t.points[0] ?? [0, 0];
    g.setAttribute('transform', `translate(${x} ${y})`);
    const rect = document.createElementNS(SVG_NS, 'rect');
    set(rect, { x: -width / 2, y: -TOKEN.height / 2, width, height: TOKEN.height, rx: TOKEN.height / 2 });
    const label = document.createElementNS(SVG_NS, 'text');
    set(label, { x: 0, y: 0 });
    label.textContent = shown;
    g.append(rect, label);
    this.layer.append(g);
    return g;
  }

  /** Writes a state: every badge, and the values in the text alternative. */
  private write(state: Snapshot): void {
    for (const old of this.svg.querySelectorAll(':scope > .dl-badge')) old.remove();
    for (const [key, value] of Object.entries(state)) {
      if (value === '') continue;
      const rect = this.element(key)?.querySelector(':scope > rect');
      if (rect instanceof SVGRectElement) this.layer.before(badge(key, rect, value));
    }
    if (!this.words) return;
    for (const old of this.words.querySelectorAll('.dl-value-of')) old.remove();
    for (const name of this.words.querySelectorAll<HTMLElement>('.dl-name[data-element]')) {
      const key = name.dataset['element'] ?? '';
      const value = Object.hasOwn(state, key) ? state[key] : undefined;
      if (value !== undefined && value !== '') name.after(valueSlot(key, value));
    }
  }

  private element(key: string): Element | null {
    return this.svg.querySelector(`[data-element="${CSS.escape(key)}"]`);
  }

  private mark(keys: readonly string[], cls: string): void {
    for (const key of keys) {
      const el = this.element(key);
      if (!el) continue;
      el.classList.add(cls);
      this.marked.add(el);
    }
  }

  private unmark(): void {
    for (const el of this.marked) el.classList.remove(HIGHLIGHTED, ARRIVED);
    this.marked.clear();
  }
}

/** How late a phase may start and still continue the last one's clock: about two frames. */
const CHAIN_MS = 40;

/** A timeline time in milliseconds (a number in every engine today; CSSNumberish allows more). */
function toMs(t: CSSNumberish | null): number | null {
  return typeof t === 'number' && Number.isFinite(t) ? t : null;
}

/** Read at each step, so a change of the setting applies from the next step. */
function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A value badge, as the renderer draws it (render/diagram.ts). */
function badge(key: string, rect: SVGRectElement, value: string): SVGGElement {
  const [x, y, width] = [rect.x.baseVal.value, rect.y.baseVal.value, rect.width.baseVal.value];
  const shown = badgeText(value, width);
  const w = badgeWidth(shown);
  const right = x + width + BADGE.overhang;
  const g = document.createElementNS(SVG_NS, 'g');
  g.setAttribute('class', 'dl-badge');
  g.setAttribute('data-badge', key);
  if (shown !== value) {
    const title = document.createElementNS(SVG_NS, 'title');
    title.textContent = value;
    g.append(title);
  }
  const pill = document.createElementNS(SVG_NS, 'rect');
  set(pill, { x: right - w, y: y - BADGE.height / 2, width: w, height: BADGE.height, rx: 4 });
  const label = document.createElementNS(SVG_NS, 'text');
  set(label, { x: right - w / 2, y });
  label.textContent = shown;
  g.append(pill, label);
  return g;
}

/** " (value v)" after an element's name in the text alternative, as the renderer writes it. */
function valueSlot(key: string, value: string): HTMLSpanElement {
  const slot = document.createElement('span');
  slot.className = 'dl-value-of';
  slot.dataset['element'] = key;
  const v = document.createElement('span');
  v.className = 'dl-value';
  v.textContent = value;
  slot.append(' (value ', v, ')');
  return slot;
}

function set(el: Element, attrs: Readonly<Record<string, number>>): void {
  for (const [name, v] of Object.entries(attrs)) el.setAttribute(name, String(Math.round(v * 100) / 100));
}

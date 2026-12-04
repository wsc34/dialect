/**
 * Playback controls (WBS 6.2.2; FR-66; D-029; design system: controls). One row of 44 px buttons
 * below the diagram (play or pause, step back, step forward, reset), the speed, and then
 * "Step 2 of 4".
 * Clicking the drawing plays or pauses too.
 *
 * Buttons that cannot act are `aria-disabled`, not `disabled`, so focus never drops to the page
 * when, say, the last step ends under the keyboard.
 *
 * Captions (WBS 6.2.4, FR-68): the step on show's caption is under the buttons, and a polite
 * live region announces each step's caption once, as the step starts, and says where step back
 * and reset went. It holds text only: nothing in it is focusable or moves focus.
 */
import { icon } from './icon.js';
import type { Player } from './player.js';

const ICON = {
  play: 'M8 5v14l11-7z',
  pause: 'M7 5h4v14H7zM13 5h4v14h-4z',
  back: 'M6 5h2v14H6zM19 5v14L9 12z',
  forward: 'M16 5h2v14h-2zM5 5v14l10-7z',
  reset: 'M12 5a7 7 0 1 1-7 7h2a5 5 0 1 0 5-5v3L7 6l5-4z',
} as const;

export class Controls {
  readonly root: HTMLDivElement;
  private readonly toggle: HTMLButtonElement;
  private readonly back: HTMLButtonElement;
  private readonly forward: HTMLButtonElement;
  private readonly reset: HTMLButtonElement;
  private readonly count: HTMLSpanElement;
  private readonly speed: HTMLLabelElement;
  private readonly caption: HTMLParagraphElement;
  private readonly live: HTMLDivElement;

  constructor(
    doc: Document,
    name: string,
    private readonly player: Player,
  ) {
    this.root = doc.createElement('div');
    this.root.className = 'dl-controls';
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', name);
    this.toggle = button(doc, 'dl-control-play', () => this.playOrPause());
    this.back = button(
      doc,
      'dl-control-back',
      () => {
        player.stepBack();
        this.announce(player.current === 0 ? 'Back to the start' : player.captionOf(player.current));
      },
      'Back',
      'Step back',
      ICON.back,
    );
    this.forward = button(
      doc,
      'dl-control-forward',
      () => void player.stepForward(),
      'Next',
      'Next step',
      ICON.forward,
    );
    this.reset = button(
      doc,
      'dl-control-reset',
      () => {
        player.reset();
        this.announce('Back to the start');
      },
      'Reset',
      undefined,
      ICON.reset,
    );
    this.speed = speedControl(doc, (rate) => player.setRate(rate));
    this.count = doc.createElement('span');
    this.count.className = 'dl-step-count';
    this.caption = doc.createElement('p');
    this.caption.className = 'dl-caption';
    this.live = doc.createElement('div');
    this.live.className = 'dl-live';
    this.live.setAttribute('aria-live', 'polite');
    this.live.setAttribute('aria-atomic', 'true');
    this.root.append(
      this.toggle,
      this.back,
      this.forward,
      this.reset,
      this.speed,
      this.count,
      this.caption,
      this.live,
    );
    this.update();
  }

  /** A step has started: announce its caption, once (FR-68). */
  stepStarted(caption: string): void {
    this.announce(caption);
  }

  private announce(text: string): void {
    this.live.textContent = text;
  }

  /** Plays, or pauses if playing: the play button and a click on the drawing. */
  playOrPause(): void {
    if (this.player.isPlaying) this.player.pause();
    else void this.player.play();
  }

  /** Shows the player's state. Called on every change. */
  update(): void {
    const p = this.player;
    const finished = p.position >= p.length && !p.isPlaying && !p.isPaused;
    const [label, d] = p.isPlaying
      ? ['Pause', ICON.pause]
      : finished
        ? ['Replay', ICON.reset]
        : ['Play', ICON.play];
    setLabel(this.toggle, label, d);
    disable(this.back, p.current === 0);
    disable(this.forward, p.position >= p.length);
    disable(this.reset, p.current === 0 && !p.isPlaying && !p.isPaused);
    this.caption.textContent = p.captionOf(p.current);
    this.count.textContent =
      p.current === 0
        ? `${p.length} ${p.length === 1 ? 'step' : 'steps'}`
        : `Step ${p.current} of ${p.length}`;
  }
}

/** Speed (WBS 6.2.7, FR-67): a labelled select of 0.5×, 1× and 2×, 1× chosen. */
function speedControl(doc: Document, choose: (rate: number) => void): HTMLLabelElement {
  const label = doc.createElement('label');
  label.className = 'dl-speed';
  const text = doc.createElement('span');
  text.textContent = 'Speed';
  const select = doc.createElement('select');
  for (const rate of [0.5, 1, 2]) {
    const option = doc.createElement('option');
    option.value = String(rate);
    option.textContent = `${rate}×`;
    option.selected = rate === 1;
    select.append(option);
  }
  select.addEventListener('change', () => choose(Number(select.value)));
  label.append(text, select);
  return label;
}

function button(
  doc: Document,
  cls: string,
  act: () => void,
  label = '',
  name?: string,
  d = '',
): HTMLButtonElement {
  const b = doc.createElement('button');
  b.type = 'button';
  b.className = `dl-btn dl-control ${cls}`;
  if (name) b.setAttribute('aria-label', name);
  setLabel(b, label, d);
  b.addEventListener('click', () => {
    if (b.getAttribute('aria-disabled') !== 'true') act();
  });
  return b;
}

/** Icon and visible text; the accessible name always contains the visible text (WCAG 2.5.3). */
function setLabel(b: HTMLButtonElement, label: string, d: string): void {
  if (b.dataset['label'] === label) return;
  b.dataset['label'] = label;
  const text = b.ownerDocument.createElement('span');
  text.textContent = label;
  b.replaceChildren(icon(b.ownerDocument, d, 'dl-icon'), text);
}

function disable(b: HTMLButtonElement, off: boolean): void {
  if (off) b.setAttribute('aria-disabled', 'true');
  else b.removeAttribute('aria-disabled');
}

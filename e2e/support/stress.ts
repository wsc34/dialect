/**
 * The stress document (WBS 8.1.1, NFR-04): 300 tree nodes, 60 pages, 30 diagrams and 30
 * animations, deterministic. Half the diagrams (each with its animation) sit inside pages, so they
 * start only when their card opens; the other half are spread down the document between long
 * stretches of prose, so they start only as they come near the viewport.
 */

export const STRESS = { nodes: 300, pages: 60, diagrams: 30, animations: 30 } as const;

const SECTIONS = 11;
const SUBSECTIONS = 4; // per section
const LEAVES = STRESS.nodes - 1 - SECTIONS - SECTIONS * SUBSECTIONS; // 244

const prose = (n: number): string =>
  `Paragraph ${n}. A stretch of ordinary Markdown prose, long enough that the next diagram starts below the fold: ` +
  'registers hold values the processor works on, buses carry addresses, data and control signals between the ' +
  'processor and memory, and each step of the fetch-execute cycle moves one value along one of them. ' +
  'Students read the diagram, then play the animation, then read the caption of each step. '.repeat(2);

function diagram(id: string, i: number): string {
  const extra = i % 3 === 0 ? ', ACC, ALU' : i % 3 === 1 ? ', ACC' : '';
  return [
    `\`\`\`diagram id=${id} title="Processor and memory ${i + 1}"`,
    `box CPU: CU, PC, MAR, MDR, CIR${extra}`,
    'box Main Memory',
    'wire PC -> MAR',
    'wire MDR -> CIR',
    'bus address: MAR -> Main Memory',
    'bus data: MDR <-> Main Memory',
    'bus control: CU <-> Main Memory',
    '```',
    '',
    `\`\`\`animation for=${id} name="Fetch ${i + 1}"`,
    `start: PC = ${i}`,
    '1: PC -> MAR',
    '2: MAR -> Main Memory; "read": CU ~> Main Memory',
    `3: "LDA ${i}": Main Memory -> MDR; set PC = ${i + 1}`,
    '4: MDR -> CIR',
    '```',
  ].join('\n');
}

function table(i: number): string {
  return [
    '| Register | Holds | Width |',
    '|----------|-------|------:|',
    `| PC | the address of the next instruction (${i}) | 16 |`,
    '| MAR | the address being read or written | 16 |',
    '| MDR | the value being read or written | 8 |',
  ].join('\n');
}

export function stressDocument(): string {
  // The tree: a root, 11 sections, 4 subsections each, and 244 leaves.
  const titles: { title: string; depth: number }[] = [{ title: 'Stress document', depth: 0 }];
  let leaf = 0;
  for (let s = 1; s <= SECTIONS; s++) {
    titles.push({ title: `${s} Section ${s}`, depth: 1 });
    for (let u = 1; u <= SUBSECTIONS; u++) {
      titles.push({ title: `${s}.${u} Subsection ${s}.${u}`, depth: 2 });
      const index = (s - 1) * SUBSECTIONS + (u - 1);
      const count =
        Math.floor(LEAVES / (SECTIONS * SUBSECTIONS)) + (index < LEAVES % (SECTIONS * SUBSECTIONS) ? 1 : 0);
      for (let l = 1; l <= count; l++, leaf++)
        titles.push({ title: `${s}.${u}.${l} Topic ${leaf + 1}`, depth: 3 });
    }
  }
  // Pages: every section and subsection (55), and the first five leaves.
  const paged = [
    ...titles.filter((t) => t.depth === 1 || t.depth === 2),
    ...titles.filter((t) => t.depth === 3).slice(0, 5),
  ].map((t) => t.title);

  const out: string[] = ['# Stress document', '', prose(0), '', '```tree'];
  for (const t of titles) out.push(t.depth === 0 ? t.title : `${'  '.repeat(t.depth - 1)}- ${t.title}`);
  out.push('```', '');

  paged.forEach((title, p) => {
    out.push(`:::page ${title}`, prose(p + 1), '', table(p));
    if (p < STRESS.diagrams / 2) out.push('', diagram(`card-${p + 1}`, p));
    out.push(':::', '');
  });

  for (let d = 0; d < STRESS.diagrams / 2; d++) {
    out.push(
      `## Part ${d + 1}`,
      '',
      prose(100 + d),
      '',
      prose(200 + d),
      '',
      diagram(`doc-${d + 1}`, d),
      '',
      prose(300 + d),
      '',
    );
  }
  return out.join('\n');
}

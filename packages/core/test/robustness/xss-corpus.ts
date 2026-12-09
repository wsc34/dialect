/**
 * XSS corpus across every syntax position (WBS 8.2.1, NFR-06). Each payload is placed in every
 * place author text can go: front matter, fence attributes, tree titles, page titles and bodies,
 * diagram ids, titles, box, field and bus names, and animation names, values, labels and
 * captions. Payloads call `__x(n)`, so a browser test can see any that runs; each also carries
 * the marker `XSS<n>`, so a test can find where it landed.
 *
 * Used by `xss-positions.test.ts` (the compiled HTML, every payload in every position) and by
 * `e2e/xss-positions.spec.ts` (the same documents built by the CLI and run in three browsers).
 */

/** Payloads: markup, attribute and context breakouts, URL schemes, entities and odd characters. */
export const PAYLOADS: readonly string[] = [
  '<script>__x(1)</script>XSS1',
  '"><img src=x onerror=__x(2)>XSS2',
  "'><img src=x onerror=__x(3)>XSS3",
  '" onfocus="__x(4)" autofocus="XSS4',
  "' onfocus='__x(5)' autofocus='XSS5",
  'javascript:__x(6)//XSS6',
  '</dl-tree></dl-page></template></svg><img src=x onerror=__x(7)>XSS7',
  '<svg onload=__x(8)>XSS8',
  ']]><img src=x onerror=__x(9)>XSS9',
  '<!--<img src=x onerror=__x(10)>-->XSS10',
  '</style></script><img src=x onerror=__x(11)>XSS11',
  '</textarea></title><img src=x onerror=__x(12)>XSS12',
  '&lt;img src=x onerror=__x(13)&gt;XSS13',
  '&#60;img src=x onerror=__x(14)&#62;XSS14',
  '[XSS15](javascript:__x(15))',
  '![XSS16](javascript:__x(16))',
  '<a href="javascript:__x(17)">XSS17</a>',
  '{{__x(18)}}${__x(18)}XSS18',
  'x" style="position:fixed;inset:0;background:red" data-x="XSS19',
  '#x" onmouseover="__x(20)XSS20',
  '__proto__ constructor XSS21',
  '\u0000\u2028\u202e<img src=x onerror=__x(22)>XSS22',
];

/** The payload as a double-quoted string (dq-string): `"` and `\` escaped, NUL dropped. */
function quoted(p: string): string {
  return `"${p.replace(/\0/g, '').replace(/[\\"]/g, (c) => `\\${c}`)}"`;
}

/** One line of front matter: the payload can't hold a line break there. */
const oneLine = (p: string): string => p.replace(/[\r\n\u2028\u2029]/g, ' ');

/**
 * A document with the payload in every position. Bare (unquoted) forms are used where the
 * grammar allows them; quoted forms everywhere, so the payload reaches the parser whole.
 */
export function corpusDocument(p: string): string {
  const q = quoted(p);
  const line = oneLine(p);
  const box = quoted(`${p} box`);
  const field = quoted(`${p} field`);
  return [
    '---',
    `title: ${line}`,
    `theme: ${line}`,
    `diagram-style: ${line}`,
    `${line.replace(/[^A-Za-z0-9_-]/g, '') || 'x'}: ${line}`,
    '---',
    '',
    `# Heading ${line}`,
    '',
    `Prose ${line}`,
    '',
    // A chart, with the payload as root, as a node with a page, and as a node without one.
    `\`\`\`tree layout=${q} open=${q} ${line.replace(/[\s"=]/g, '') || 'x'}=1`,
    line,
    `- ${line}`,
    `- Second ${line}`,
    '  - [Link ' + line + '](javascript:__x(99))',
    '  - `code ' + line + '`',
    '```',
    '',
    // An outline of the same.
    '```tree layout=outline open=all',
    `Outline ${line}`,
    `- ${line}`,
    '```',
    '',
    `:::page ${line}`,
    `Body ${line}`,
    '',
    '| Head | ' + line.replace(/\|/g, '\\|') + ' |',
    '|---|---|',
    '| Cell | ' + line.replace(/\|/g, '\\|') + ' |',
    '',
    // A diagram and its animation, bound by valid ids, with the payload in every free-text place.
    `\`\`\`diagram id=d1 title=${q}`,
    `box ${box}: ${field}, Field`,
    'box Memory',
    `wire ${field} -> Memory`,
    `bus ${q}: Field <-> Memory`,
    '```',
    '',
    `\`\`\`animation for=d1 name=${q}`,
    `start: Field = ${q}, ${field} = 1`,
    `1: ${q}: Field -> Memory`,
    `2: ${q}: ${field} ~> Memory`,
    `3: caption ${q}`,
    `4: set Memory = ${q}`,
    `5: highlight ${box}; clear Field`,
    '```',
    ':::',
    '',
    // Orphan and duplicate pages, so the payload reaches the fallback sections and diagnostics.
    `:::page Orphan ${line}`,
    'Orphan body.',
    ':::',
    '',
    `:::page Orphan ${line}`,
    'Duplicate body.',
    ':::',
    '',
    // The payload as an id, as timings and as unknown keys: invalid values, so diagnostics.
    `\`\`\`diagram id=${q} layout=${q}`,
    `box ${box}`,
    '```',
    '',
    `\`\`\`animation for=${q} duration=${q} hold=${q} ${line.replace(/[^a-z]/g, '') || 'x'}=${q}`,
    `1: ${q}: A -> B`,
    '```',
    '',
  ].join('\n');
}

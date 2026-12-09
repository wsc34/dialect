/**
 * SVG images in site mode (M7 audit A7-03, D-127). An SVG is a document: opened on its own (a
 * link to it, or its URL typed), its scripts run on the site's origin, and the pages' CSP does not
 * cover it. So site mode copies an SVG only after passing it through an allowlist of static
 * drawing elements and attributes, and leaves it out, with a warning, if what remains is not an
 * SVG. As `<img>`, which is how Markdown shows images, an SVG never runs script, so nothing a page
 * can show is lost.
 *
 * Removed: `<script>`, `<foreignObject>`, links (`<a>`, keeping what they wrap), animation
 * (`<animate>`, `<set>` and the rest can rewrite attributes into `javascript:` URLs), every
 * element not listed, event handlers and every attribute not listed, `href`s other than `#id` and
 * raster `data:` images, and any `url(…)` that leaves the file, in attributes and in `<style>`.
 */
import sanitizeHtml from 'sanitize-html';

const ELEMENTS = [
  ...['svg', 'g', 'defs', 'symbol', 'use', 'title', 'desc', 'switch', 'style', 'image'],
  ...['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon'],
  ...['text', 'tspan', 'textPath'],
  ...['linearGradient', 'radialGradient', 'stop', 'pattern', 'clipPath', 'mask', 'marker'],
  ...['filter', 'feBlend', 'feColorMatrix', 'feComponentTransfer', 'feComposite', 'feFlood'],
  ...['feGaussianBlur', 'feMerge', 'feMergeNode', 'feOffset', 'feDropShadow', 'feMorphology'],
  ...['feTurbulence', 'feDisplacementMap', 'feFuncR', 'feFuncG', 'feFuncB', 'feFuncA', 'feTile'],
  ...['feConvolveMatrix', 'feDiffuseLighting', 'feSpecularLighting', 'feDistantLight'],
  ...['fePointLight', 'feSpotLight', 'feImage'],
];

const ATTRIBUTES = [
  ...['xmlns', 'xmlns:xlink', 'version', 'id', 'class', 'style', 'lang', 'xml:lang', 'xml:space'],
  ...['width', 'height', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'fx', 'fy', 'fr'],
  ...['d', 'points', 'pathLength', 'viewBox', 'preserveAspectRatio', 'transform', 'href', 'xlink:href'],
  ...['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity'],
  ...['stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray'],
  ...['stroke-dashoffset', 'opacity', 'color', 'display', 'visibility', 'overflow', 'clip-rule'],
  ...['clip-path', 'mask', 'filter', 'marker-start', 'marker-mid', 'marker-end', 'paint-order'],
  ...['vector-effect', 'shape-rendering', 'text-rendering', 'image-rendering', 'color-interpolation'],
  ...['color-interpolation-filters', 'stop-color', 'stop-opacity', 'offset', 'flood-color'],
  ...['flood-opacity', 'lighting-color', 'mix-blend-mode', 'isolation'],
  ...['font-family', 'font-size', 'font-style', 'font-weight', 'font-variant', 'font-stretch'],
  ...['text-anchor', 'dominant-baseline', 'alignment-baseline', 'baseline-shift', 'letter-spacing'],
  ...['word-spacing', 'text-decoration', 'writing-mode', 'direction', 'unicode-bidi'],
  ...['dx', 'dy', 'rotate', 'textLength', 'lengthAdjust', 'startOffset', 'method', 'spacing', 'side'],
  ...['gradientUnits', 'gradientTransform', 'spreadMethod', 'patternUnits', 'patternContentUnits'],
  ...['patternTransform', 'clipPathUnits', 'maskUnits', 'maskContentUnits', 'markerUnits'],
  ...['markerWidth', 'markerHeight', 'refX', 'refY', 'orient', 'filterUnits', 'primitiveUnits'],
  ...['in', 'in2', 'result', 'mode', 'type', 'values', 'operator', 'k1', 'k2', 'k3', 'k4'],
  ...['stdDeviation', 'edgeMode', 'tableValues', 'slope', 'intercept', 'amplitude', 'exponent'],
  ...['baseFrequency', 'numOctaves', 'seed', 'stitchTiles', 'scale', 'xChannelSelector'],
  ...['yChannelSelector', 'radius', 'order', 'kernelMatrix', 'divisor', 'bias', 'targetX'],
  ...['targetY', 'preserveAlpha', 'surfaceScale', 'diffuseConstant', 'specularConstant'],
  ...['specularExponent', 'kernelUnitLength', 'azimuth', 'elevation', 'z', 'pointsAtX'],
  ...['pointsAtY', 'pointsAtZ', 'limitingConeAngle', 'requiredFeatures', 'systemLanguage'],
];

/** `#id`, or a raster image inlined as data: nothing that leaves the file or runs. */
const SAFE_HREF = /^\s*(?:#|data:image\/(?:png|jpeg|gif|webp);)/i;
/**
 * A `url(…)` that does not point inside the file, a CSS import, or any CSS escape (`u\\72l(` is
 * still `url(` to a browser). Entities are decoded before this runs.
 */
const OUTSIDE_URL = /url\s*\(\s*(?!['"]?\s*#)|@import|\\/i;

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ELEMENTS,
  allowedAttributes: { '*': ATTRIBUTES },
  allowedSchemes: [],
  allowedSchemesAppliedToAttributes: [],
  // Text inside these is dropped with the element.
  nonTextTags: ['script', 'foreignObject', 'metadata', 'noscript', 'iframe'],
  allowVulnerableTags: true, // `<style>` is allowed; its text is checked by `exclusiveFilter`.
  parser: { xmlMode: true, lowerCaseTags: false, lowerCaseAttributeNames: false, decodeEntities: true },
  transformTags: {
    '*': (tagName, attribs) => {
      const kept: Record<string, string> = {};
      for (const [name, value] of Object.entries(attribs)) {
        if ((name === 'href' || name === 'xlink:href') && !SAFE_HREF.test(value)) continue;
        if (OUTSIDE_URL.test(value)) continue;
        kept[name] = value;
      }
      return { tagName, attribs: kept };
    },
  },
  // A whole `<style>` goes if it reaches outside the file (its text is not filtered piecemeal).
  exclusiveFilter: (frame) => frame.tag === 'style' && OUTSIDE_URL.test(frame.text),
};

/** Anything the allowlist would remove that matters: said so, so the author knows. */
const ACTIVE =
  /<\s*(?:script|foreignObject|a|animate\w*|set|iframe|embed|object)\b|\son\w+\s*=|javascript:|@import/i;

export interface CleanedSvg {
  /** The cleaned file, or undefined if what remains is not an SVG: leave it out. */
  readonly svg: string | undefined;
  /** Whether scripts, handlers, links or animation were removed. */
  readonly changed: boolean;
}

/** Cleans one SVG file's text (see the module comment). */
export function cleanSvg(source: string): CleanedSvg {
  const svg = sanitizeHtml(source, OPTIONS).trim();
  const changed = ACTIVE.test(source);
  return { svg: /^<svg[\s>]/.test(svg) ? `${svg}\n` : undefined, changed };
}

import type { IconNode } from './icon-node';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const ICON_VIEW_BOX_SIZE = 24;

export interface IconRendering {
  readonly size: number;
  readonly strokeWidth: number;
}

/** Construit l'élément `<svg>` d'une icône Lucide : trait `currentColor`, extrémités arrondies. */
export function createIconSvg(
  ownerDocument: Document,
  iconNode: IconNode,
  rendering: IconRendering,
): SVGSVGElement {
  const svg = ownerDocument.createElementNS(SVG_NAMESPACE, 'svg');
  const svgAttributes = {
    width: rendering.size,
    height: rendering.size,
    viewBox: `0 0 ${ICON_VIEW_BOX_SIZE} ${ICON_VIEW_BOX_SIZE}`,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': rendering.strokeWidth,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
  };
  applyAttributes(svg, svgAttributes);
  for (const [tagName, attributes] of iconNode) {
    const shape = ownerDocument.createElementNS(SVG_NAMESPACE, tagName);
    applyAttributes(shape, attributes);
    svg.append(shape);
  }
  return svg;
}

function applyAttributes(element: Element, attributes: Readonly<Record<string, string | number>>) {
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value));
  }
}

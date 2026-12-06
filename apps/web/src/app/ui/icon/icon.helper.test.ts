import { describe, expect, it } from 'vitest';
import { createIconSvg } from './icon.helper';
import { PrinterIcon } from './icons';

describe('createIconSvg', () => {
  it('draws a decorative Lucide icon with the requested size and stroke', () => {
    const svg = createIconSvg(document, PrinterIcon, { size: 18, strokeWidth: 1.75 });

    expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(svg.getAttribute('width')).toBe('18');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    expect(svg.getAttribute('stroke-width')).toBe('1.75');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.children).toHaveLength(PrinterIcon.length);
    expect(svg.querySelector('rect')?.getAttribute('rx')).toBe('1');
  });
});

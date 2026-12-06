import { describe, expect, it } from 'vitest';
import { listFocusableElements, resolveTrapTarget } from './focus-trap.helper';

function buildContainer(markup: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = markup;
  return container;
}

describe('listFocusableElements', () => {
  it('lists the controls that take the keyboard focus', () => {
    const container = buildContainer(`
      <a href="#x">lien</a>
      <button>actif</button>
      <button disabled>inactif</button>
      <input type="text" />
      <input type="hidden" />
      <select></select>
      <div tabindex="0">zone</div>
      <div tabindex="-1">programmatique</div>
    `);

    expect(listFocusableElements(container).map((element) => element.tagName)).toEqual([
      'A',
      'BUTTON',
      'INPUT',
      'SELECT',
      'DIV',
    ]);
  });
});

describe('resolveTrapTarget', () => {
  const first = document.createElement('button');
  const middle = document.createElement('button');
  const last = document.createElement('button');
  const elements = [first, middle, last];

  it('wraps from the last element to the first one', () => {
    expect(resolveTrapTarget(elements, last, false)).toBe(first);
  });

  it('wraps from the first element to the last one with shift', () => {
    expect(resolveTrapTarget(elements, first, true)).toBe(last);
  });

  it('lets the browser move inside the window', () => {
    expect(resolveTrapTarget(elements, middle, false)).toBeNull();
    expect(resolveTrapTarget(elements, middle, true)).toBeNull();
    expect(resolveTrapTarget(elements, first, false)).toBeNull();
    expect(resolveTrapTarget(elements, last, true)).toBeNull();
  });

  it('brings back a focus that left the window', () => {
    expect(resolveTrapTarget(elements, document.body, false)).toBe(first);
    expect(resolveTrapTarget(elements, null, true)).toBe(last);
  });

  it('does nothing without focusable element', () => {
    expect(resolveTrapTarget([], null, false)).toBeNull();
  });
});

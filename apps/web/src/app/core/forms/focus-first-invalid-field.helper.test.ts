import { describe, expect, it } from 'vitest';
import { focusFirstInvalidField, readInputValue } from './focus-first-invalid-field.helper';

describe('focusFirstInvalidField', () => {
  it('focuses the first field marked invalid', () => {
    const container = document.createElement('div');
    container.innerHTML =
      '<input id="valid" /><input id="first" aria-invalid="true" /><input id="second" aria-invalid="true" />';
    document.body.append(container);

    const hasInvalidField = focusFirstInvalidField(container);

    expect(hasInvalidField).toBe(true);
    expect(document.activeElement?.id).toBe('first');
    container.remove();
  });

  it('reports when no field is invalid', () => {
    const container = document.createElement('div');
    container.innerHTML = '<input aria-invalid="false" />';

    expect(focusFirstInvalidField(container)).toBe(false);
  });
});

describe('readInputValue', () => {
  it('reads the value of the field that emitted the event', () => {
    const input = document.createElement('input');
    input.value = 'Open';
    const event = new Event('input');
    input.addEventListener('input', (inputEvent) => {
      expect(readInputValue(inputEvent)).toBe('Open');
    });

    input.dispatchEvent(event);
  });
});

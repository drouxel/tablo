import { describe, expect, it } from 'vitest';
import { formatIsoDate, formatIsoDateWithWeekday, formatLocalIsoDate } from './iso-date.helper';

describe('formatLocalIsoDate', () => {
  it('pads the month and the day of the local calendar', () => {
    expect(formatLocalIsoDate(new Date(2026, 2, 4, 23, 59))).toBe('2026-03-04');
  });
});

describe('formatIsoDate', () => {
  it('writes the day in French', () => {
    expect(formatIsoDate('2026-11-28')).toBe('28 novembre 2026');
  });

  it('does not depend on the local time zone', () => {
    expect(formatIsoDate('2026-01-01')).toBe('1 janvier 2026');
  });
});

describe('formatIsoDateWithWeekday', () => {
  it('prefixes the weekday', () => {
    expect(formatIsoDateWithWeekday('2026-11-28')).toBe('samedi 28 novembre 2026');
  });
});

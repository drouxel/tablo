import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLOCK_TICK_MILLISECONDS, ClockService } from './clock.service';

describe('ClockService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-14T10:00:00.000Z'));
    TestBed.configureTestingModule({ providers: [ClockService] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('advances every second', () => {
    const clock = TestBed.inject(ClockService);

    vi.advanceTimersByTime(CLOCK_TICK_MILLISECONDS * 3);

    expect(clock.now()).toEqual(new Date('2026-03-14T10:00:03.000Z'));
  });

  it('stops ticking when destroyed', () => {
    const clock = TestBed.inject(ClockService);
    TestBed.resetTestingModule();

    vi.advanceTimersByTime(CLOCK_TICK_MILLISECONDS * 3);

    expect(clock.now()).toEqual(new Date('2026-03-14T10:00:00.000Z'));
  });
});

import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SCORE_ALERT_SOUND_STORAGE_KEY, ScoreAlertSound } from './score-alert-sound.service';

class FakeAudioParam {
  value = 0;
  readonly setValueAtTime = vi.fn();
  readonly exponentialRampToValueAtTime = vi.fn();
}

class FakeAudioNode {
  readonly frequency = new FakeAudioParam();
  readonly gain = new FakeAudioParam();
  readonly connect = vi.fn((node: unknown) => node);
  readonly start = vi.fn();
  readonly stop = vi.fn();
}

class FakeAudioContext {
  static readonly instances: FakeAudioContext[] = [];
  readonly currentTime = 1;
  readonly destination = {};
  readonly oscillators: FakeAudioNode[] = [];
  readonly resume = vi.fn(() => Promise.resolve());

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createOscillator(): FakeAudioNode {
    const oscillator = new FakeAudioNode();
    this.oscillators.push(oscillator);
    return oscillator;
  }

  createGain(): FakeAudioNode {
    return new FakeAudioNode();
  }
}

describe('ScoreAlertSound', () => {
  beforeEach(() => {
    localStorage.clear();
    FakeAudioContext.instances.length = 0;
    vi.stubGlobal('AudioContext', FakeAudioContext);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is disabled by default and plays nothing', () => {
    const sound = TestBed.inject(ScoreAlertSound);

    sound.playIfEnabled();

    expect(sound.isEnabled()).toBe(false);
    expect(FakeAudioContext.instances).toHaveLength(0);
  });

  it('beeps when enabled, which also unlocks the browser audio', () => {
    const sound = TestBed.inject(ScoreAlertSound);

    sound.toggle();

    expect(sound.isEnabled()).toBe(true);
    const [context] = FakeAudioContext.instances;
    expect(context?.resume).toHaveBeenCalled();
    expect(context?.oscillators.map((oscillator) => oscillator.frequency.value)).toEqual([
      880, 1175,
    ]);
    expect(context?.oscillators[0]?.start).toHaveBeenCalledTimes(1);
  });

  it('beeps on a submitted score when enabled and reuses its audio context', () => {
    const sound = TestBed.inject(ScoreAlertSound);
    sound.toggle();

    sound.playIfEnabled();

    expect(FakeAudioContext.instances).toHaveLength(1);
    expect(FakeAudioContext.instances[0]?.oscillators).toHaveLength(4);
  });

  it('remembers the choice and can be turned off again', () => {
    const sound = TestBed.inject(ScoreAlertSound);
    sound.toggle();
    expect(localStorage.getItem(SCORE_ALERT_SOUND_STORAGE_KEY)).toBe('on');

    sound.toggle();

    expect(sound.isEnabled()).toBe(false);
    expect(localStorage.getItem(SCORE_ALERT_SOUND_STORAGE_KEY)).toBeNull();
  });

  it('restores an enabled choice at startup', () => {
    localStorage.setItem(SCORE_ALERT_SOUND_STORAGE_KEY, 'on');

    expect(TestBed.inject(ScoreAlertSound).isEnabled()).toBe(true);
  });

  it('stays silent without Web Audio support', () => {
    vi.stubGlobal('AudioContext', undefined);
    const sound = TestBed.inject(ScoreAlertSound);

    expect(() => sound.toggle()).not.toThrow();
    expect(sound.isEnabled()).toBe(true);
  });

  it('keeps working when the storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const sound = TestBed.inject(ScoreAlertSound);

    sound.toggle();

    expect(sound.isEnabled()).toBe(true);
    vi.restoreAllMocks();
  });
});

import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export const SCORE_ALERT_SOUND_STORAGE_KEY = 'tablo.score-alert-sound';

const ENABLED_VALUE = 'on';
const BEEP_FREQUENCIES_HERTZ: readonly number[] = [880, 1175];
const BEEP_DURATION_SECONDS = 0.14;
const BEEP_GAP_SECONDS = 0.06;
const BEEP_VOLUME = 0.12;

/** Bip de la salle quand un score arrive à valider ; désactivé par défaut, le choix est mémorisé. */
@Injectable({ providedIn: 'root' })
export class ScoreAlertSound {
  private readonly document = inject(DOCUMENT);
  private readonly isEnabledState = signal(this.readStoredChoice());
  private audioContext: AudioContext | null = null;

  readonly isEnabled = this.isEnabledState.asReadonly();

  /** Active ou coupe le son ; l'activation joue un bip, ce qui débloque le son du navigateur. */
  toggle(): void {
    const isEnabled = !this.isEnabledState();
    this.isEnabledState.set(isEnabled);
    this.writeStoredChoice(isEnabled);
    if (isEnabled) {
      this.beep();
    }
  }

  /** Joue le bip si le son est activé. */
  playIfEnabled(): void {
    if (this.isEnabledState()) {
      this.beep();
    }
  }

  private beep(): void {
    const audioContext = this.obtainAudioContext();
    if (audioContext === null) {
      return;
    }
    void audioContext.resume();
    BEEP_FREQUENCIES_HERTZ.forEach((frequency, index) => {
      const startTime =
        audioContext.currentTime + index * (BEEP_DURATION_SECONDS + BEEP_GAP_SECONDS);
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(BEEP_VOLUME, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + BEEP_DURATION_SECONDS);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(startTime);
      oscillator.stop(startTime + BEEP_DURATION_SECONDS);
    });
  }

  private obtainAudioContext(): AudioContext | null {
    const audioContextConstructor = this.document.defaultView?.AudioContext;
    if (audioContextConstructor === undefined) {
      return null;
    }
    this.audioContext ??= new audioContextConstructor();
    return this.audioContext;
  }

  private readStoredChoice(): boolean {
    try {
      return (
        this.document.defaultView?.localStorage.getItem(SCORE_ALERT_SOUND_STORAGE_KEY) ===
        ENABLED_VALUE
      );
    } catch {
      return false;
    }
  }

  private writeStoredChoice(isEnabled: boolean): void {
    try {
      const storage = this.document.defaultView?.localStorage;
      if (isEnabled) {
        storage?.setItem(SCORE_ALERT_SOUND_STORAGE_KEY, ENABLED_VALUE);
      } else {
        storage?.removeItem(SCORE_ALERT_SOUND_STORAGE_KEY);
      }
    } catch {
      return;
    }
  }
}

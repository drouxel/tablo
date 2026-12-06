import { DestroyRef, Injectable, inject, signal } from '@angular/core';

export const CLOCK_TICK_MILLISECONDS = 1_000;

/** Horloge à signal : `now` avance chaque seconde tant que le service existe. */
@Injectable()
export class ClockService {
  private readonly nowState = signal(new Date());

  readonly now = this.nowState.asReadonly();

  constructor() {
    const intervalHandle = setInterval(
      () => this.nowState.set(new Date()),
      CLOCK_TICK_MILLISECONDS,
    );
    inject(DestroyRef).onDestroy(() => clearInterval(intervalHandle));
  }
}

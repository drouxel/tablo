import { type Signal, type WritableSignal, computed, effect, signal } from '@angular/core';
import {
  FIRST_CAROUSEL_STEP,
  type LiveCarouselStep,
  type LiveViewKind,
  findNextCarouselStep,
  isSameCarouselStep,
  isSameCarouselStepList,
  resolveCarouselStep,
} from '../../core/live/live-carousel.helper';

export interface LiveCarouselOptions {
  readonly steps: Signal<readonly LiveCarouselStep[]>;
  readonly intervalMilliseconds: Signal<number>;
  readonly isInitiallyActive: boolean;
}

/** Fait défiler les vues de l'écran live ; une sélection manuelle l'interrompt. À créer en contexte d'injection. */
export class LiveCarousel {
  private readonly requestedStepState = signal<LiveCarouselStep>(FIRST_CAROUSEL_STEP);
  private readonly isActiveState: WritableSignal<boolean>;
  private readonly advanceCountState = signal(0);
  private readonly steps: Signal<readonly LiveCarouselStep[]>;

  readonly isActive: Signal<boolean>;
  readonly currentStep: Signal<LiveCarouselStep>;

  constructor(options: LiveCarouselOptions) {
    this.isActiveState = signal(options.isInitiallyActive);
    this.isActive = this.isActiveState.asReadonly();
    this.steps = computed(() => options.steps(), { equal: isSameCarouselStepList });
    this.currentStep = computed(
      () =>
        this.isActiveState()
          ? resolveCarouselStep(this.steps(), this.requestedStepState())
          : this.requestedStepState(),
      { equal: isSameCarouselStep },
    );
    effect((onCleanup) => {
      if (!this.isActiveState()) {
        return;
      }
      this.currentStep();
      this.advanceCountState();
      const timeoutHandle = setTimeout(() => this.advance(), options.intervalMilliseconds());
      onCleanup(() => clearTimeout(timeoutHandle));
    });
  }

  /** Affiche une vue précise et suspend le carrousel. */
  select(view: LiveViewKind): void {
    this.requestedStepState.set({ view, poolPageIndex: 0 });
    this.isActiveState.set(false);
  }

  toggle(): void {
    this.isActiveState.update((isActive) => !isActive);
  }

  private advance(): void {
    this.requestedStepState.set(findNextCarouselStep(this.steps(), this.currentStep()));
    this.advanceCountState.update((count) => count + 1);
  }
}

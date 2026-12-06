import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { RefereeAuthService } from '../../core/auth/referee-auth.service';
import {
  focusFirstInvalidField,
  readInputValue,
} from '../../core/forms/focus-first-invalid-field.helper';
import { NotFoundNavigationService } from '../../core/routing/not-found-navigation.service';
import { ThemeService } from '../../core/theme/theme.service';
import { PublicTournamentStore } from '../../core/tournament/public-tournament.store';
import { Alert } from '../../ui/alert/alert';
import { Brand } from '../../ui/brand/brand';
import { buildDescribedBy } from '../../ui/form-field/described-by.helper';
import { FormField } from '../../ui/form-field/form-field';
import { LoadFailure } from '../../ui/load-failure/load-failure';
import {
  PIN_REQUIRED_MESSAGE,
  isTournamentNotFoundFailure,
  resolveLoginFailure,
} from './referee-login-messages.helper';

@Component({
  selector: 'app-referee-login-page',
  imports: [Alert, Brand, FormField, LoadFailure],
  templateUrl: './referee-login-page.html',
  styleUrl: './referee-login-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RefereeLoginPage {
  readonly tournamentId = input.required<string>();

  private readonly authService = inject(RefereeAuthService);
  private readonly router = inject(Router);
  private readonly notFoundNavigation = inject(NotFoundNavigationService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly tournamentStore = inject(PublicTournamentStore);
  protected readonly pin = signal('');
  protected readonly pinErrorMessage = signal<string | null>(null);
  protected readonly formMessage = signal<string | null>(null);
  protected readonly isSubmitting = signal(false);

  constructor() {
    inject(ThemeService).useRouteDefault('light');
    effect(() => void this.tournamentStore.load(this.tournamentId()));
    effect(() => {
      if (this.tournamentStore.status() === 'not-found') {
        this.notFoundNavigation.showNotFound();
      }
    });
  }

  protected updatePin(event: Event): void {
    this.pin.set(readInputValue(event));
    this.pinErrorMessage.set(null);
  }

  protected ariaInvalid(): 'true' | null {
    return this.pinErrorMessage() === null ? null : 'true';
  }

  protected describedBy(): string | null {
    return buildDescribedBy('login-pin', {
      hasHint: false,
      hasError: this.pinErrorMessage() !== null,
    });
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.isSubmitting()) {
      return;
    }
    if (this.pin().length === 0) {
      this.showFailure(PIN_REQUIRED_MESSAGE, null);
      return;
    }
    this.isSubmitting.set(true);
    this.formMessage.set(null);
    const result = await this.authService.login(this.tournamentId(), this.pin());
    this.isSubmitting.set(false);
    if (result.isOk) {
      await this.router.navigate(['/t', this.tournamentId(), 'admin']);
    } else if (isTournamentNotFoundFailure(result.failure)) {
      this.notFoundNavigation.showNotFound();
    } else {
      const outcome = resolveLoginFailure(result.failure);
      this.showFailure(outcome.pinErrorMessage, outcome.formMessage);
    }
  }

  private showFailure(pinErrorMessage: string | null, formMessage: string | null): void {
    this.pinErrorMessage.set(pinErrorMessage);
    this.formMessage.set(formMessage);
    afterNextRender(() => focusFirstInvalidField(this.host.nativeElement), {
      injector: this.injector,
    });
  }
}

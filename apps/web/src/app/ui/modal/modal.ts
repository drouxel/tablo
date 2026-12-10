import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  type OnDestroy,
  afterNextRender,
  inject,
  input,
  output,
} from '@angular/core';
import { Icon } from '../icon/icon';
import { XIcon } from '../icon/icons';
import { listFocusableElements, resolveTrapTarget } from './focus-trap.helper';

let nextModalIdentifier = 0;

/** Fenêtre modale : garde le focus à l'intérieur, se ferme avec Échap et rend le focus à sa fermeture. */
@Component({
  selector: 'app-modal',
  imports: [Icon],
  templateUrl: './modal.html',
  styleUrl: './modal.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeRequested.emit()',
    '(document:keydown.tab)': 'keepFocusInside($event)',
    '(document:keydown.shift.tab)': 'keepFocusInside($event)',
  },
})
export class Modal implements OnDestroy {
  readonly heading = input.required<string>();
  readonly isWide = input(false);
  readonly closeRequested = output();

  protected readonly xIcon = XIcon;
  protected readonly headingId = `modal-heading-${(nextModalIdentifier += 1)}`;

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly previouslyFocusedElement = this.document.activeElement;

  constructor() {
    afterNextRender(() => this.focusInitialElement());
  }

  ngOnDestroy(): void {
    if (
      this.previouslyFocusedElement instanceof HTMLElement &&
      this.previouslyFocusedElement.isConnected
    ) {
      this.previouslyFocusedElement.focus();
    }
  }

  protected closeOnBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeRequested.emit();
    }
  }

  protected keepFocusInside(event: Event): void {
    const dialog = this.host.nativeElement.querySelector<HTMLElement>('.dialog');
    if (dialog === null) {
      return;
    }
    const target = resolveTrapTarget(
      listFocusableElements(dialog),
      this.document.activeElement,
      (event as KeyboardEvent).shiftKey,
    );
    if (target !== null) {
      event.preventDefault();
      target.focus();
    }
  }

  private focusInitialElement(): void {
    const body = this.host.nativeElement.querySelector<HTMLElement>('.body');
    const initialElement =
      body?.querySelector<HTMLElement>('[data-autofocus]') ??
      (body === null ? undefined : listFocusableElements(body)[0]) ??
      this.host.nativeElement.querySelector<HTMLElement>('.dialog');
    initialElement?.focus();
  }
}

import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
} from '@angular/core';
import { createIconSvg } from './icon.helper';
import type { IconNode } from './icon-node';

const DEFAULT_ICON_SIZE = 24;
const DEFAULT_STROKE_WIDTH = 1.75;

@Component({
  selector: 'app-icon',
  template: '',
  styles: ':host { display: inline-flex; flex: none; }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Icon {
  readonly icon = input.required<IconNode>();
  readonly size = input(DEFAULT_ICON_SIZE);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);

  constructor() {
    effect(() => {
      const svg = createIconSvg(this.document, this.icon(), {
        size: this.size(),
        strokeWidth: DEFAULT_STROKE_WIDTH,
      });
      this.host.nativeElement.replaceChildren(svg);
    });
  }
}

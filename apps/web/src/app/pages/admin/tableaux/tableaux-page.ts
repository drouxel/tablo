import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BracketListStore } from '../../../core/brackets/bracket-list.store';
import { Icon } from '../../../ui/icon/icon';
import { PlusIcon } from '../../../ui/icon/icons';
import { LoadFailure } from '../../../ui/load-failure/load-failure';
import { PageHeader } from '../../../ui/page-header/page-header';
import { StatusBadge } from '../../../ui/status-badge/status-badge';
import { buildBracketCards } from './bracket-card.helper';

@Component({
  selector: 'app-tableaux-page',
  imports: [Icon, LoadFailure, PageHeader, RouterLink, StatusBadge],
  templateUrl: './tableaux-page.html',
  styleUrl: './tableaux-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableauxPage {
  readonly tournamentId = input.required<string>();

  protected readonly store = inject(BracketListStore);
  protected readonly plusIcon = PlusIcon;
  protected readonly cards = computed(() => buildBracketCards(this.store.brackets()));

  constructor() {
    effect(() => void this.store.load(this.tournamentId()));
  }
}

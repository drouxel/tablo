import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { BracketRanking } from '@tablo/contracts';
import type { RankingExportFormat } from '../../core/export/ranking-download.service';
import { formatPlaceRange } from '../../core/rankings/ranking-labels.helper';
import { Icon } from '../icon/icon';
import { FileSpreadsheetIcon, FileTextIcon, TrophyIcon } from '../icon/icons';

/** Classement final d'un tableau : sections, places (ex-æquo en plage) et exports. */
@Component({
  selector: 'app-ranking-card',
  imports: [Icon],
  templateUrl: './ranking-card.html',
  styleUrl: './ranking-card.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingCard {
  readonly ranking = input.required<BracketRanking>();
  readonly isTitleVisible = input(true);
  readonly exportRequested = output<RankingExportFormat>();

  protected readonly icons = {
    csv: FileSpreadsheetIcon,
    pdf: FileTextIcon,
    trophy: TrophyIcon,
  };
  protected readonly formatPlaceRange = formatPlaceRange;
}

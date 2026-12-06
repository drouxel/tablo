import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import type { ImportLineError } from '@tablo/contracts';
import type { ApiFailure } from '../../../core/api/api-failure';
import { describeGenericFailure } from '../../../core/api/api-failure.helper';
import { BracketListStore } from '../../../core/brackets/bracket-list.store';
import { formatCountLabel } from '../../../core/format/count-label.helper';
import { type CsvPreview, readCsvPreview } from '../../../core/players/player-csv-file.helper';
import { PlayerDirectoryStore } from '../../../core/players/player-directory.store';
import { readImportRejection } from '../../../core/players/player-failure.helper';
import {
  describeImportLineError,
  describeImportSummary,
} from '../../../core/players/player-labels.helper';
import { Alert } from '../../../ui/alert/alert';
import { Icon } from '../../../ui/icon/icon';
import { LoaderIcon } from '../../../ui/icon/icons';
import { Modal } from '../../../ui/modal/modal';

type ImportOutcome =
  | { readonly kind: 'success'; readonly summary: string }
  | {
      readonly kind: 'rejected';
      readonly lineErrors: readonly ImportLineError[];
      readonly hasOnlyForceableErrors: boolean;
    }
  | { readonly kind: 'failed'; readonly message: string };

const FILE_READ_FAILURE_MESSAGE = 'Ce fichier ne peut pas être lu. Choisissez un autre fichier.';

@Component({
  selector: 'app-players-import-dialog',
  imports: [Alert, Icon, Modal],
  templateUrl: './players-import-dialog.html',
  styleUrl: './players-import-dialog.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayersImportDialog {
  readonly closed = output();

  protected readonly loaderIcon = LoaderIcon;
  protected readonly preview = signal<CsvPreview | null>(null);
  protected readonly isSending = signal(false);
  protected readonly formatCountLabel = formatCountLabel;
  protected readonly describeImportLineError = describeImportLineError;
  protected readonly outcome = signal<ImportOutcome | null>(null);
  protected readonly successSummary = computed(() => {
    const outcome = this.outcome();
    return outcome?.kind === 'success' ? outcome.summary : null;
  });
  protected readonly rejection = computed(() => {
    const outcome = this.outcome();
    return outcome?.kind === 'rejected' ? outcome : null;
  });
  protected readonly failureMessage = computed(() => {
    const outcome = this.outcome();
    return outcome?.kind === 'failed' ? outcome.message : null;
  });

  private readonly directory = inject(PlayerDirectoryStore);
  private readonly bracketStore = inject(BracketListStore);

  protected async chooseFile(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.item(0) ?? null;
    this.outcome.set(null);
    this.preview.set(null);
    if (file === null) {
      return;
    }
    try {
      this.preview.set(await readCsvPreview(file));
    } catch {
      this.outcome.set({ kind: 'failed', message: FILE_READ_FAILURE_MESSAGE });
    }
  }

  protected async send(shouldForcePolicyConflicts: boolean): Promise<void> {
    const preview = this.preview();
    if (preview === null || this.isSending()) {
      return;
    }
    this.isSending.set(true);
    this.outcome.set(null);
    const result = await this.directory.importCsv(preview.text, shouldForcePolicyConflicts);
    this.isSending.set(false);
    if (result.isOk) {
      await this.bracketStore.refresh();
      this.outcome.set({ kind: 'success', summary: describeImportSummary(result.value) });
    } else {
      this.outcome.set(this.describeFailure(result.failure));
    }
  }

  private describeFailure(failure: ApiFailure): ImportOutcome {
    const rejection = readImportRejection(failure);
    return rejection === null
      ? { kind: 'failed', message: describeGenericFailure(failure) }
      : {
          kind: 'rejected',
          lineErrors: rejection.lineErrors,
          hasOnlyForceableErrors: rejection.hasOnlyForceableErrors,
        };
  }
}

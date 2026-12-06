import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { BracketListStore } from '../../../core/brackets/bracket-list.store';
import { formatCountLabel } from '../../../core/format/count-label.helper';
import { readInputValue } from '../../../core/forms/focus-first-invalid-field.helper';
import { PlayerDirectoryStore } from '../../../core/players/player-directory.store';
import {
  type PlayerStatusFilter,
  countPlayersByStatus,
  filterPlayers,
  formatPlayerName,
} from '../../../core/players/player-display.helper';
import { describePlayerActionFailure } from '../../../core/players/player-failure.helper';
import {
  type ForfeitOutcomeMessage,
  PLAYER_STATUS_PRESENTATIONS,
} from '../../../core/players/player-labels.helper';
import { Alert } from '../../../ui/alert/alert';
import { ConfirmDialog } from '../../../ui/confirm-dialog/confirm-dialog';
import { Icon } from '../../../ui/icon/icon';
import {
  FileUpIcon,
  GitForkIcon,
  PencilIcon,
  SearchIcon,
  TrashIcon,
  UserCheckIcon,
  UserPlusIcon,
  XIcon,
} from '../../../ui/icon/icons';
import { LoadFailure } from '../../../ui/load-failure/load-failure';
import { PageHeader } from '../../../ui/page-header/page-header';
import { StatusBadge } from '../../../ui/status-badge/status-badge';
import { PlayerFormDialog } from './player-form-dialog';
import { PlayerRegistrationsDialog } from './player-registrations-dialog';
import { buildPlayerRows } from './player-row.helper';
import { PlayerStatusDialog } from './player-status-dialog';
import { PlayersImportDialog } from './players-import-dialog';

type PlayerDialog =
  | { readonly kind: 'form'; readonly playerId: string | null }
  | { readonly kind: 'registrations' | 'status' | 'delete'; readonly playerId: string }
  | { readonly kind: 'import' };

interface PageFeedback {
  readonly tone: 'success' | 'warning';
  readonly headline: string;
  readonly details: readonly string[];
}

const STATUS_FILTER_OPTIONS: readonly { value: PlayerStatusFilter; label: string }[] = [
  { value: 'ALL', label: 'Tous les statuts' },
  { value: 'PRESENT', label: PLAYER_STATUS_PRESENTATIONS.PRESENT.label },
  { value: 'ABSENT', label: PLAYER_STATUS_PRESENTATIONS.ABSENT.label },
  { value: 'FORFAIT', label: PLAYER_STATUS_PRESENTATIONS.FORFAIT.label },
];

@Component({
  selector: 'app-joueurs-page',
  imports: [
    Alert,
    ConfirmDialog,
    Icon,
    LoadFailure,
    PageHeader,
    PlayerFormDialog,
    PlayerRegistrationsDialog,
    PlayerStatusDialog,
    PlayersImportDialog,
    StatusBadge,
  ],
  templateUrl: './joueurs-page.html',
  styleUrl: './joueurs-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JoueursPage {
  readonly tournamentId = input.required<string>();

  protected readonly directory = inject(PlayerDirectoryStore);
  protected readonly bracketStore = inject(BracketListStore);
  protected readonly icons = {
    fileUp: FileUpIcon,
    gitFork: GitForkIcon,
    pencil: PencilIcon,
    search: SearchIcon,
    trash: TrashIcon,
    userCheck: UserCheckIcon,
    userPlus: UserPlusIcon,
    x: XIcon,
  };
  protected readonly statusFilterOptions = STATUS_FILTER_OPTIONS;
  protected readonly searchText = signal('');
  protected readonly statusFilter = signal<PlayerStatusFilter>('ALL');
  protected readonly dialog = signal<PlayerDialog | null>(null);
  protected readonly feedback = signal<PageFeedback | null>(null);
  protected readonly deleteErrorMessage = signal<string | null>(null);
  protected readonly isDeleting = signal(false);
  protected readonly rows = computed(() =>
    buildPlayerRows(
      filterPlayers(this.directory.players(), {
        searchText: this.searchText(),
        status: this.statusFilter(),
      }),
      this.bracketStore.bracketNamesById(),
    ),
  );
  protected readonly subtitle = computed(() => {
    const counts = countPlayersByStatus(this.directory.players());
    const total = formatCountLabel(this.directory.playerCount(), 'joueur', 'joueurs');
    return `${total} · ${formatCountLabel(counts.PRESENT, 'présent', 'présents')}`;
  });
  protected readonly dialogPlayer = computed(() => {
    const currentDialog = this.dialog();
    return currentDialog !== null && 'playerId' in currentDialog && currentDialog.playerId !== null
      ? (this.directory.playersById().get(currentDialog.playerId) ?? null)
      : null;
  });
  protected readonly dialogPlayerName = computed(() => {
    const player = this.dialogPlayer();
    return player === null ? '' : formatPlayerName(player);
  });

  private readonly searchField = viewChild<ElementRef<HTMLInputElement>>('searchField');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  constructor() {
    effect(() => void this.bracketStore.load(this.tournamentId()));
  }

  protected updateSearch(event: Event): void {
    this.searchText.set(readInputValue(event));
  }

  protected updateStatusFilter(event: Event): void {
    this.statusFilter.set(readInputValue(event) as PlayerStatusFilter);
  }

  protected open(dialog: PlayerDialog): void {
    this.deleteErrorMessage.set(null);
    this.dialog.set(dialog);
  }

  protected closeDialog(): void {
    this.dialog.set(null);
  }

  protected showSavedPlayer(): void {
    this.feedback.set(null);
    this.closeDialog();
  }

  protected showForfeitOutcome(outcome: ForfeitOutcomeMessage): void {
    this.feedback.set({
      tone: 'success',
      headline: outcome.headline,
      details: outcome.details,
    });
    this.closeDialog();
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>('.feedback-alert')
          ?.scrollIntoView?.({ block: 'nearest' }),
      { injector: this.injector },
    );
  }

  protected dismissFeedback(): void {
    this.feedback.set(null);
  }

  protected async deleteDialogPlayer(): Promise<void> {
    const player = this.dialogPlayer();
    if (player === null || this.isDeleting()) {
      return;
    }
    this.isDeleting.set(true);
    this.deleteErrorMessage.set(null);
    const result = await this.directory.remove(player.id);
    this.isDeleting.set(false);
    if (result.isOk) {
      await this.bracketStore.refresh();
      this.closeDialog();
      afterNextRender(() => this.searchField()?.nativeElement.focus(), { injector: this.injector });
    } else {
      this.deleteErrorMessage.set(describePlayerActionFailure(result.failure));
    }
  }
}

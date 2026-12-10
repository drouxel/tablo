import { Injectable, computed, inject, signal } from '@angular/core';
import type { ImportLineError } from '@tablo/contracts';
import {
  type BracketValueGroup,
  type DelimitedTable,
  type FormImportResult,
  type FullNameOrder,
  type ImportColumnRole,
  buildFormImport,
  buildHeaderSignature,
  detectHeaderRow,
  groupBracketValues,
  normalizeImportKey,
  parseDelimitedText,
  suggestColumnRoles,
} from '@tablo/domain';
import type { ApiFailure } from '../api/api-failure';
import { describeGenericFailure } from '../api/api-failure.helper';
import { BracketListStore } from '../brackets/bracket-list.store';
import { PlayerDirectoryStore } from '../players/player-directory.store';
import { readImportRejection } from '../players/player-failure.helper';
import { describeImportSummary } from '../players/player-labels.helper';
import {
  type BracketSelection,
  type StoredBracketChoices,
  areAllGroupsChosen,
  buildBracketChoices,
  resolveBracketSelection,
  toStoredChoices,
} from './import-bracket-choices.helper';
import {
  countColumns,
  describeColumns,
  readHeaderCells,
  selectDataRecords,
  validateColumnRoles,
} from './import-column-roles.helper';
import type { ImportSourceText } from './import-file.helper';
import { summarizeFormImport } from './import-line-label.helper';
import {
  type ImportProfile,
  loadImportProfile,
  resolveBrowserStorage,
  saveImportProfile,
} from './import-profile.helper';

export type ImportStep = 'source' | 'columns' | 'brackets' | 'preview';

export type ImportOutcome =
  | { readonly kind: 'success'; readonly summary: string }
  | {
      readonly kind: 'rejected';
      readonly lineErrors: readonly ImportLineError[];
      readonly hasOnlyForceableErrors: boolean;
    }
  | { readonly kind: 'failed'; readonly message: string };

const NO_RECORD_MESSAGE = 'Aucune ligne n’a été trouvée : le fichier ou le texte collé est vide.';
const ONLY_HEADER_MESSAGE =
  'Il n’y a que la ligne de titres : aucune inscription à importer. Décochez « La première ligne contient les titres » si elle contient un joueur.';
const FILE_READ_FAILURE_MESSAGE = 'Ce fichier ne peut pas être lu. Choisissez un autre fichier.';
const CANONICAL_TITLE_KEYS = ['nom', 'prenom', 'niveau', 'tableaux'];
const BRACKET_OPEN_STATUS = 'BROUILLON';

/** État de l'assistant d'import : source, correspondance des colonnes, tableaux, aperçu et envoi. */
@Injectable()
export class ImportWizardStore {
  private readonly directory = inject(PlayerDirectoryStore);
  private readonly bracketStore = inject(BracketListStore);
  private readonly storage = resolveBrowserStorage();
  private storedChoices: StoredBracketChoices = {};
  private isMappingResolved = false;

  readonly step = signal<ImportStep>('source');
  readonly pastedText = signal('');
  readonly fileName = signal<string | null>(null);
  readonly table = signal<DelimitedTable | null>(null);
  readonly hasReadFailure = signal(false);
  readonly hasHeaderRow = signal(false);
  readonly columnRoles = signal<readonly ImportColumnRole[]>([]);
  readonly fullNameOrder = signal<FullNameOrder>('FIRST_THEN_LAST');
  readonly bracketSelection = signal<BracketSelection>(new Map());
  readonly excludedLineNumbers = signal<ReadonlySet<number>>(new Set());
  readonly hasSkippedMapping = signal(false);
  readonly isSending = signal(false);
  readonly outcome = signal<ImportOutcome | null>(null);

  readonly columns = computed(() => {
    const table = this.table();
    return table === null ? [] : describeColumns(table, this.hasHeaderRow());
  });
  readonly dataRecordCount = computed(() => {
    const table = this.table();
    return table === null ? 0 : selectDataRecords(table, this.hasHeaderRow()).length;
  });
  readonly sourceIssue = computed(() => {
    if (this.hasReadFailure()) {
      return FILE_READ_FAILURE_MESSAGE;
    }
    if (this.table() === null) {
      return this.fileName() === null && this.pastedText() === '' ? null : NO_RECORD_MESSAGE;
    }
    return this.dataRecordCount() === 0 ? ONLY_HEADER_MESSAGE : null;
  });
  readonly columnIssue = computed(() => validateColumnRoles(this.columnRoles()));
  readonly hasBracketsColumn = computed(() => this.columnRoles().includes('BRACKETS'));
  readonly openBracketNames = computed(() =>
    this.bracketStore
      .brackets()
      .filter((bracket) => bracket.status === BRACKET_OPEN_STATUS)
      .map((bracket) => bracket.name),
  );
  readonly bracketGroups = computed<readonly BracketValueGroup[]>(() => {
    const table = this.table();
    return table === null || !this.hasBracketsColumn()
      ? []
      : groupBracketValues(table, this.hasHeaderRow(), this.columnRoles(), this.openBracketNames());
  });
  readonly areBracketsResolved = computed(() =>
    areAllGroupsChosen(this.bracketGroups(), this.bracketSelection()),
  );
  readonly steps = computed<readonly ImportStep[]>(() =>
    this.hasBracketsColumn()
      ? ['source', 'columns', 'brackets', 'preview']
      : ['source', 'columns', 'preview'],
  );
  readonly stepNumber = computed(() => this.steps().indexOf(this.step()) + 1);
  readonly result = computed<FormImportResult | null>(() => {
    const table = this.table();
    if (table === null || this.step() !== 'preview') {
      return null;
    }
    return buildFormImport(table, {
      hasHeaderRow: this.hasHeaderRow(),
      columnRoles: this.columnRoles(),
      fullNameOrder: this.fullNameOrder(),
      bracketChoices: buildBracketChoices(this.bracketGroups(), this.bracketSelection()),
      excludedLineNumbers: this.excludedLineNumbers(),
    });
  });
  readonly summary = computed(() => {
    const result = this.result();
    return result === null ? null : summarizeFormImport(result);
  });
  readonly canGoNext = computed(() => {
    switch (this.step()) {
      case 'source':
        return this.table() !== null && this.sourceIssue() === null;
      case 'columns':
        return this.columnIssue() === null;
      case 'brackets':
        return this.areBracketsResolved();
      case 'preview':
        return false;
    }
  });
  readonly canSend = computed(() => {
    const summary = this.summary();
    return (
      summary !== null && summary.errorCount === 0 && summary.playerCount > 0 && !this.isSending()
    );
  });
  readonly playerNameByLine = computed(
    () =>
      new Map(
        (this.result()?.lines ?? []).map((line) => [
          line.lineNumber,
          `${line.firstName} ${line.lastName}`.trim(),
        ]),
      ),
  );

  loadSource(source: ImportSourceText): void {
    this.hasReadFailure.set(false);
    this.fileName.set(source.fileName);
    this.excludedLineNumbers.set(new Set());
    this.bracketSelection.set(new Map());
    this.outcome.set(null);
    const table = parseDelimitedText(source.text.trim() === '' ? '' : source.text);
    if (table.records.length === 0) {
      this.table.set(null);
      return;
    }
    this.table.set(table);
    this.hasHeaderRow.set(detectHeaderRow(table));
    this.applyColumnSuggestions(table);
  }

  loadPastedText(text: string): void {
    this.pastedText.set(text);
    this.loadSource({ fileName: null, text });
  }

  loadFile(source: ImportSourceText): void {
    this.pastedText.set('');
    this.loadSource(source);
  }

  failFileRead(): void {
    this.table.set(null);
    this.fileName.set(null);
    this.hasReadFailure.set(true);
  }

  setHasHeaderRow(hasHeaderRow: boolean): void {
    const table = this.table();
    this.hasHeaderRow.set(hasHeaderRow);
    this.bracketSelection.set(new Map());
    if (table !== null) {
      this.applyColumnSuggestions(table);
    }
  }

  setColumnRole(columnIndex: number, role: ImportColumnRole): void {
    this.columnRoles.update((roles) =>
      roles.map((current, index) => (index === columnIndex ? role : current)),
    );
  }

  setFullNameOrder(order: FullNameOrder): void {
    this.fullNameOrder.set(order);
  }

  chooseBracket(groupKey: string, bracketName: string | null): void {
    this.bracketSelection.update((selection) => new Map(selection).set(groupKey, bracketName));
  }

  setLineExcluded(lineNumber: number, isExcluded: boolean): void {
    this.excludedLineNumbers.update((lineNumbers) => {
      const updated = new Set(lineNumbers);
      if (isExcluded) {
        updated.add(lineNumber);
      } else {
        updated.delete(lineNumber);
      }
      return updated;
    });
  }

  next(): void {
    if (!this.canGoNext()) {
      return;
    }
    this.hasSkippedMapping.set(false);
    switch (this.step()) {
      case 'source':
        this.leaveSource();
        break;
      case 'columns':
        this.enterBracketsOrPreview();
        break;
      case 'brackets':
        this.step.set('preview');
        break;
      case 'preview':
        break;
    }
  }

  previous(): void {
    const steps = this.steps();
    const previousStep = steps[steps.indexOf(this.step()) - 1];
    if (previousStep !== undefined) {
      this.hasSkippedMapping.set(false);
      this.step.set(previousStep);
    }
  }

  editMapping(): void {
    this.hasSkippedMapping.set(false);
    this.step.set('columns');
  }

  async send(shouldForcePolicyConflicts: boolean): Promise<void> {
    const result = this.result();
    if (result === null || !this.canSend()) {
      return;
    }
    this.isSending.set(true);
    this.outcome.set(null);
    const response = await this.directory.importRows(result.rows, shouldForcePolicyConflicts);
    this.isSending.set(false);
    if (response.isOk) {
      this.rememberProfile();
      await this.bracketStore.refresh();
      this.outcome.set({ kind: 'success', summary: describeImportSummary(response.value) });
    } else {
      this.outcome.set(describeFailure(response.failure));
    }
  }

  private applyColumnSuggestions(table: DelimitedTable): void {
    const hasHeaderRow = this.hasHeaderRow();
    const headerCells = readHeaderCells(table, hasHeaderRow);
    const profile = hasHeaderRow
      ? loadImportProfile(this.storage, buildHeaderSignature(headerCells))
      : null;
    const isProfileUsable = profile !== null && profile.columnRoles.length === countColumns(table);
    this.columnRoles.set(
      isProfileUsable ? profile.columnRoles : suggestColumnRoles(table, hasHeaderRow),
    );
    this.fullNameOrder.set(isProfileUsable ? profile.fullNameOrder : 'FIRST_THEN_LAST');
    this.storedChoices = isProfileUsable ? profile.bracketChoices : {};
    this.isMappingResolved = isProfileUsable || isCanonicalFormat(headerCells);
  }

  private leaveSource(): void {
    if (!this.isMappingResolved || this.columnIssue() !== null) {
      this.step.set('columns');
      return;
    }
    this.enterBracketsOrPreview();
    this.hasSkippedMapping.set(true);
    if (this.step() === 'brackets' && this.areBracketsResolved()) {
      this.step.set('preview');
    }
  }

  private enterBracketsOrPreview(): void {
    if (!this.hasBracketsColumn()) {
      this.step.set('preview');
      return;
    }
    this.bracketSelection.set(
      resolveBracketSelection(
        this.bracketGroups(),
        this.bracketSelection(),
        this.storedChoices,
        new Set(this.openBracketNames()),
      ),
    );
    this.step.set('brackets');
  }

  private rememberProfile(): void {
    const table = this.table();
    if (table === null || !this.hasHeaderRow()) {
      return;
    }
    const profile: ImportProfile = {
      columnRoles: this.columnRoles(),
      fullNameOrder: this.fullNameOrder(),
      bracketChoices: {
        ...this.storedChoices,
        ...toStoredChoices(buildBracketChoices(this.bracketGroups(), this.bracketSelection())),
      },
    };
    saveImportProfile(this.storage, buildHeaderSignature(readHeaderCells(table, true)), profile);
  }
}

function isCanonicalFormat(headerCells: readonly string[]): boolean {
  return (
    headerCells.length === CANONICAL_TITLE_KEYS.length &&
    headerCells.every((cell, index) => normalizeImportKey(cell) === CANONICAL_TITLE_KEYS[index])
  );
}

function describeFailure(failure: ApiFailure): ImportOutcome {
  const rejection = readImportRejection(failure);
  return rejection === null
    ? { kind: 'failed', message: describeGenericFailure(failure) }
    : {
        kind: 'rejected',
        lineErrors: rejection.lineErrors,
        hasOnlyForceableErrors: rejection.hasOnlyForceableErrors,
      };
}

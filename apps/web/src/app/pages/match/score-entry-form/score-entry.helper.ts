import {
  type MatchScoreRules,
  type MatchScoreViolation,
  type SetScore,
  type SetsWon,
  countSetsWon,
  findMatchScoreViolations,
} from '@tablo/domain';

export type ScoreSide = 'player1' | 'player2';

export interface SetDraft {
  readonly player1Text: string;
  readonly player2Text: string;
}

export interface ScoreEntryRow extends SetDraft {
  readonly setNumber: number;
  readonly errorMessage: string | null;
}

export interface ScoreEntryView {
  readonly rows: readonly ScoreEntryRow[];
  readonly setsWon: SetsWon;
  readonly sets: readonly SetScore[];
  readonly canSend: boolean;
}

const MAXIMUM_POINTS_DIGITS = 3;
const EMPTY_DRAFT: SetDraft = { player1Text: '', player2Text: '' };

/** Ne garde que des chiffres, pour qu'un champ numérique ne reçoive jamais de texte libre. */
export function sanitizePointsText(rawText: string): string {
  return rawText.replace(/\D/g, '').slice(0, MAXIMUM_POINTS_DIGITS);
}

/** Retourne les manches avec le score d'un joueur modifié ; crée les manches manquantes. */
export function updateSetDraft(
  drafts: readonly SetDraft[],
  setIndex: number,
  side: ScoreSide,
  rawText: string,
): SetDraft[] {
  const paddedDrafts = Array.from(
    { length: Math.max(drafts.length, setIndex + 1) },
    (_, index) => drafts[index] ?? EMPTY_DRAFT,
  );
  const text = sanitizePointsText(rawText);
  return trimTrailingEmptyDrafts(
    paddedDrafts.map((draft, index) =>
      index === setIndex ? { ...draft, [`${side}Text`]: text } : draft,
    ),
  );
}

function trimTrailingEmptyDrafts(drafts: readonly SetDraft[]): SetDraft[] {
  const lastFilledIndex = drafts.findLastIndex(
    (draft) => draft.player1Text !== '' || draft.player2Text !== '',
  );
  return drafts.slice(0, lastFilledIndex + 1);
}

/** Retourne les manches sans la dernière. */
export function removeLastSetDraft(drafts: readonly SetDraft[]): SetDraft[] {
  return drafts.slice(0, -1);
}

export function describeSetViolation(
  violation: MatchScoreViolation,
  rules: MatchScoreRules,
): string | null {
  if (violation.code === 'SETS_AFTER_MATCH_END') {
    return 'Le match est déjà décidé. Effacez cette manche.';
  }
  if (violation.code !== 'INVALID_SET') {
    return null;
  }
  switch (violation.setViolation) {
    case 'TWO_POINT_LEAD_REQUIRED':
      return "2 points d'écart requis";
    case 'WINNER_BELOW_POINTS_PER_SET':
      return `Le vainqueur doit atteindre ${rules.pointsPerSet} points`;
    case 'POINTS_MUST_BE_NON_NEGATIVE_INTEGERS':
      return 'Saisissez des nombres entiers positifs';
  }
}

/** Explique pourquoi l'envoi est impossible : une manche à corriger, ou des manches à saisir. */
export function describeSendHint(view: ScoreEntryView, rules: MatchScoreRules): string {
  return view.rows.some((row) => row.errorMessage !== null)
    ? 'Corrigez la manche signalée pour envoyer le score.'
    : `Saisissez les manches jusqu'à ce qu'un joueur en gagne ${rules.setsToWin}.`;
}

function isComplete(draft: SetDraft): boolean {
  return draft.player1Text !== '' && draft.player2Text !== '';
}

function toSetScore(draft: SetDraft): SetScore {
  return { player1Points: Number(draft.player1Text), player2Points: Number(draft.player2Text) };
}

function indexRowViolations(
  violations: readonly MatchScoreViolation[],
  rules: MatchScoreRules,
): Map<number, string> {
  const messages = new Map<number, string>();
  for (const violation of violations) {
    const message = describeSetViolation(violation, rules);
    if (message !== null && 'setNumber' in violation) {
      messages.set(violation.setNumber, message);
    }
  }
  return messages;
}

function isNextSetExpected(
  hasRowViolation: boolean,
  isEveryDraftComplete: boolean,
  setsWon: SetsWon,
  rules: MatchScoreRules,
): boolean {
  const isDecided = Math.max(setsWon.player1, setsWon.player2) >= rules.setsToWin;
  return isEveryDraftComplete && !hasRowViolation && !isDecided;
}

function toRows(
  drafts: readonly SetDraft[],
  rowMessages: ReadonlyMap<number, string>,
): ScoreEntryRow[] {
  return drafts.map((draft, index) => ({
    ...draft,
    setNumber: index + 1,
    errorMessage: rowMessages.get(index + 1) ?? null,
  }));
}

/**
 * Construit ce que le formulaire affiche : une ligne par manche saisie plus la suivante tant que le
 * match n'est pas décidé, les erreurs sportives par manche, le score en manches et l'état d'envoi.
 */
export function buildScoreEntryView(
  drafts: readonly SetDraft[],
  rules: MatchScoreRules,
  serverViolations: readonly MatchScoreViolation[] = [],
): ScoreEntryView {
  const firstIncompleteIndex = drafts.findIndex((draft) => !isComplete(draft));
  const isEveryDraftComplete = firstIncompleteIndex < 0;
  const sets = (isEveryDraftComplete ? drafts : drafts.slice(0, firstIncompleteIndex)).map(
    toSetScore,
  );
  const violations = findMatchScoreViolations(sets, rules);
  const erroredSetNumbers = new Set(indexRowViolations(violations, rules).keys());
  const setsWon = countSetsWon(sets.filter((_, index) => !erroredSetNumbers.has(index + 1)));
  const hasNextSet = isNextSetExpected(
    erroredSetNumbers.size > 0,
    isEveryDraftComplete,
    setsWon,
    rules,
  );
  return {
    rows: toRows(
      hasNextSet ? [...drafts, EMPTY_DRAFT] : drafts,
      indexRowViolations([...violations, ...serverViolations], rules),
    ),
    setsWon,
    sets,
    canSend: drafts.length > 0 && isEveryDraftComplete && violations.length === 0,
  };
}

import type { MultiBracketPolicy, ScoreEntryMode } from '@tablo/domain';

export type MultiBracketPolicyKind = MultiBracketPolicy['kind'];

export interface ChoiceOption<TValue extends string> {
  readonly value: TValue;
  readonly label: string;
  readonly description: string;
}

export const MULTI_BRACKET_POLICY_OPTIONS: readonly ChoiceOption<MultiBracketPolicyKind>[] = [
  {
    value: 'UNLIMITED',
    label: 'Illimité',
    description: "Un joueur peut s'inscrire à autant de tableaux qu'il le souhaite.",
  },
  {
    value: 'MAX_N',
    label: 'Nombre maximal de tableaux par joueur',
    description: 'Un joueur est limité à un nombre fixe de tableaux.',
  },
  {
    value: 'EXCLUSIVE_GROUPS',
    label: 'Groupes de tableaux exclusifs',
    description: 'Certains tableaux sont incompatibles entre eux.',
  },
];

export const SCORE_ENTRY_MODE_OPTIONS: readonly ChoiceOption<ScoreEntryMode>[] = [
  {
    value: 'QR_CODE',
    label: 'Code QR de la table',
    description: 'Saisie sur mobile avec le code QR fixe de la table.',
  },
  {
    value: 'PAPER_SHEET',
    label: 'Feuille de match papier',
    description: 'Feuilles imprimées, scores saisis par le juge-arbitre.',
  },
  {
    value: 'HYBRID',
    label: 'Code QR et feuille papier',
    description: 'Codes QR des tables et feuilles de match imprimées.',
  },
];

/** Décrit la politique multi-tableaux en français, par exemple « Maximum 2 tableaux par joueur ». */
export function describeMultiBracketPolicy(policy: MultiBracketPolicy): string {
  switch (policy.kind) {
    case 'UNLIMITED':
      return 'Illimité';
    case 'MAX_N':
      return `Maximum ${policy.maximumBracketsPerPlayer} ${
        policy.maximumBracketsPerPlayer > 1 ? 'tableaux' : 'tableau'
      } par joueur`;
    case 'EXCLUSIVE_GROUPS':
      return 'Groupes de tableaux exclusifs';
  }
}

export function describeScoreEntryMode(scoreEntryMode: ScoreEntryMode): string {
  const matchingOption = SCORE_ENTRY_MODE_OPTIONS.find((option) => option.value === scoreEntryMode);
  return matchingOption?.label ?? scoreEntryMode;
}

/** Formate un nombre de tables : « 1 table », « 12 tables ». */
export function formatTableCount(tableCount: number): string {
  return `${tableCount} ${tableCount > 1 ? 'tables' : 'table'}`;
}

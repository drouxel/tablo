import type { MatchStatus } from '../matches/match-status';

export type KnockoutTreeName = 'MAIN' | 'CONSOLATION';

/** Intervalle de places (1 = vainqueur) ; `from === to` quand la place est unique. */
export interface PlaceRange {
  readonly from: number;
  readonly to: number;
}

/** D'où vient un joueur dans un match de l'arbre. `seedIndex` est l'index (0 = tête de série 1) dans la liste des engagés. */
export type SlotSource =
  | { readonly kind: 'SEED'; readonly seedIndex: number }
  | { readonly kind: 'WINNER_OF'; readonly nodeKey: string }
  | { readonly kind: 'LOSER_OF'; readonly nodeKey: string };

export interface KnockoutNode {
  /** Identifiant stable dans le tableau, fonction pure de (arbre, nombre d'engagés, tableau intégral). */
  readonly key: string;
  readonly tree: KnockoutTreeName;
  /** Groupe de matchs : `MAIN` / `CONSOLATION` pour la chaîne principale, un sous-groupe de classement sinon. */
  readonly groupKey: string;
  /** `null` pour la chaîne principale, par exemple « Places 5 à 8 » pour un sous-groupe de classement. */
  readonly groupTitle: string | null;
  /** Nom de la colonne : « Barrage », « Quarts de finale », « Demi-finales », « Finale », « Match pour la 3e place », ... */
  readonly roundName: string;
  /** Libellé du match seul : « Barrage 1 », « Quart de finale 3 », « Finale ». */
  readonly matchLabel: string;
  /** Ordre des colonnes dans le groupe (0 = premier tour joué). */
  readonly roundOrder: number;
  /** Ordre du match dans sa colonne, à partir de 1. */
  readonly position: number;
  readonly slot1: SlotSource;
  readonly slot2: SlotSource;
  /** Places décidées pour le vainqueur / le perdant de ce match ; `null` quand il continue dans l'arbre. */
  readonly winnerPlaces: PlaceRange | null;
  readonly loserPlaces: PlaceRange | null;
}

export interface KnockoutPlacementRule {
  readonly source: SlotSource;
  readonly places: PlaceRange;
}

export interface KnockoutStructure {
  readonly tree: KnockoutTreeName;
  readonly entrantCount: number;
  readonly hasFullRanking: boolean;
  /** Dans un ordre topologique : un match apparaît après ceux dont il dépend. */
  readonly nodes: readonly KnockoutNode[];
  /** Joueurs classés sans disputer de match (groupe d'un seul joueur, ou arbre d'un seul engagé). */
  readonly directPlacements: readonly KnockoutPlacementRule[];
}

export interface KnockoutSizing {
  readonly entrantCount: number;
  /** Plus grande puissance de 2 ≤ entrantCount (= taille du tableau après barrages). */
  readonly bracketSize: number;
  readonly barrageCount: number;
  readonly exemptCount: number;
}

export interface KnockoutEntrant {
  readonly playerId: string;
  /** `null` pour un tableau direct (pas de poule). */
  readonly poolId: string | null;
}

export interface KnockoutOutcome {
  readonly winnerId: string;
  readonly loserId: string;
}

/** État enregistré d'un match de l'arbre ; `outcome` n'est lu que si `status` vaut `TERMINE`. */
export interface KnockoutNodeState {
  readonly status: MatchStatus;
  readonly outcome: KnockoutOutcome | null;
}

export interface ResolvedKnockoutNode {
  readonly key: string;
  readonly player1Id: string | null;
  readonly player2Id: string | null;
  /** `EN_ATTENTE` tant qu'un joueur manque, `PRET` sinon, sauf état enregistré `EN_COURS`, `A_VALIDER` ou `TERMINE` valide. */
  readonly status: MatchStatus;
  readonly outcome: KnockoutOutcome | null;
  /** Vrai quand un résultat enregistré concerne des joueurs qui ne sont plus ceux du match : il doit être effacé. */
  readonly isOutcomeStale: boolean;
}

export interface KnockoutCorrectionPlan {
  /** Matchs aval `EN_COURS` ou `A_VALIDER` dont les joueurs changeraient : la correction est refusée. */
  readonly blockingNodeKeys: readonly string[];
  /** Matchs aval `TERMINE` dont le résultat serait effacé (en cascade). */
  readonly invalidatedNodeKeys: readonly string[];
  readonly isConfirmationRequired: boolean;
}

export interface KnockoutPlacement {
  readonly playerId: string;
  readonly places: PlaceRange;
  /** Faux tant que d'autres matchs peuvent encore modifier cette place. */
  readonly isFinal: boolean;
}

export interface AutomaticForfeit {
  readonly nodeKey: string;
  readonly forfeitedPlayerId: string;
  readonly winnerId: string;
}

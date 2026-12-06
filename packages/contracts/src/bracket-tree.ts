import {
  array,
  boolean,
  enum as enumeration,
  int,
  nullable,
  object,
  string,
  type z,
} from 'zod/mini';
import { matchStatusSchema } from './brackets';
import { entityIdSchema } from './entity-id';
import { matchPlayerSchema, setScoreSchema } from './matches';

export const knockoutTreeNameSchema = enumeration(['MAIN', 'CONSOLATION']);

export type KnockoutTreeNameResponse = z.infer<typeof knockoutTreeNameSchema>;

export const placeRangeSchema = object({ from: int(), to: int() });

export type PlaceRangeResponse = z.infer<typeof placeRangeSchema>;

export const treeMatchSchema = object({
  matchId: entityIdSchema,
  status: matchStatusSchema,
  tableNumber: nullable(int()),
  player1: nullable(matchPlayerSchema),
  player2: nullable(matchPlayerSchema),
  sets: nullable(array(setScoreSchema)),
  winnerId: nullable(entityIdSchema),
  forfeitedPlayerId: nullable(entityIdSchema),
});

export type TreeMatch = z.infer<typeof treeMatchSchema>;

export const bracketTreeNodeSchema = object({
  key: string(),
  groupKey: string(),
  groupTitle: nullable(string()),
  roundName: string(),
  matchLabel: string(),
  roundOrder: int(),
  position: int(),
  slot1Label: nullable(string()),
  slot2Label: nullable(string()),
  winnerPlaces: nullable(placeRangeSchema),
  loserPlaces: nullable(placeRangeSchema),
  match: treeMatchSchema,
});

export type BracketTreeNode = z.infer<typeof bracketTreeNodeSchema>;

export const bracketTreeSchema = object({
  tree: knockoutTreeNameSchema,
  hasFullRanking: boolean(),
  entrantCount: int(),
  isComplete: boolean(),
  nodes: array(bracketTreeNodeSchema),
});

export type BracketTree = z.infer<typeof bracketTreeSchema>;

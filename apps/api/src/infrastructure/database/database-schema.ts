import type { ColumnType, Generated } from 'kysely';

export interface InstanceSettingsTable {
  key: string;
  value: string;
}

export interface TournamentsTable {
  id: string;
  name: string;
  tournament_date: ColumnType<string, string, string>;
  table_count: number;
  multi_bracket_policy: string;
  max_brackets_per_player: number | null;
  score_entry_mode: string;
  referee_pin_hash: string;
  referee_pin_version: Generated<number>;
  public_base_url: string | null;
  created_at: Generated<Date>;
}

export interface TournamentTablesTable {
  tournament_id: string;
  number: number;
  status: Generated<string>;
  match_id: string | null;
}

export interface PlayersTable {
  id: string;
  tournament_id: string;
  first_name: string;
  last_name: string;
  rating: Generated<number>;
  global_status: Generated<string>;
  created_at: Generated<Date>;
}

export interface BracketsTable {
  id: string;
  tournament_id: string;
  name: string;
  name_key: string;
  format: string;
  sets_to_win: number;
  points_per_set: number;
  exclusive_group: string | null;
  pool_size: number | null;
  qualifiers_per_pool: number | null;
  has_consolation: boolean | null;
  has_main_full_ranking: boolean | null;
  has_consolation_full_ranking: boolean | null;
  status: Generated<string>;
  created_at: Generated<Date>;
}

export interface BracketRegistrationsTable {
  player_id: string;
  bracket_id: string;
}

export interface PoolsTable {
  id: string;
  bracket_id: string;
  name: string;
  position: number;
  tie_order: ColumnType<unknown, string | undefined, string>;
}

export interface PoolPlayersTable {
  pool_id: string;
  player_id: string;
  position: number;
}

export interface MatchesTable {
  id: string;
  bracket_id: string;
  pool_id: string | null;
  phase: Generated<string>;
  position: number;
  player1_id: string | null;
  player2_id: string | null;
  status: Generated<string>;
  winner_id: string | null;
  forfeited_player_id: string | null;
  node_key: string | null;
  round_name: string | null;
  table_number: number | null;
  sets: ColumnType<unknown, string | null, string | null>;
  started_at: Date | null;
  submitted_at: Date | null;
  finished_at: Date | null;
  created_at: Generated<Date>;
}

export interface KnockoutEntrantsTable {
  bracket_id: string;
  tree: string;
  seed_index: number;
  player_id: string;
  pool_id: string | null;
}

export interface DomainEventsTable {
  id: Generated<string>;
  tournament_id: string;
  type: string;
  payload: ColumnType<unknown, string, string>;
  occurred_at: Date;
}

export interface DatabaseSchema {
  instance_settings: InstanceSettingsTable;
  tournaments: TournamentsTable;
  tournament_tables: TournamentTablesTable;
  players: PlayersTable;
  brackets: BracketsTable;
  bracket_registrations: BracketRegistrationsTable;
  pools: PoolsTable;
  pool_players: PoolPlayersTable;
  matches: MatchesTable;
  domain_events: DomainEventsTable;
  knockout_entrants: KnockoutEntrantsTable;
}

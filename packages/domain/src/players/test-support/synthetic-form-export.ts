const HEADER_LINE = 'Horodateur,Nom,Prénom,Téléphone,Courriel,Tableau,Présent,,';
const BLANK_LINE = ',,,,,,,,';
const BLANK_LINE_POSITION = 20;
const DUPLICATE_SOURCE_POSITION = 10;
const DUPLICATE_POSITION = 40;
const PLAYER_COUNT = 60;
const FIRST_TIMESTAMPED_POSITION = 10;
const LAST_TIMESTAMPED_POSITION = 36;

const LAST_NAMES = [
  'Arnaud',
  'Barbier',
  'Chevalier',
  'Delmas',
  'Esnault',
  'Fabre',
  'Giraud',
  'Hamon',
  'Imbert',
  'Joubert',
  'Klein',
  'Lambert',
  'Maillard',
  'Nicolas',
  'Olivier',
  'Perrot',
  'Quentin',
  'Rolland',
  'Sauvage',
  'Texier',
];
const FIRST_NAMES = [
  'Alix',
  'Basile',
  'Camille',
  'Dorian',
  'Eloïse',
  'Fanny',
  'Gaspard',
  'Hugo',
  'Inès',
  'Jules',
  'Karine',
  'Lou',
];
const SPECIAL_LAST_NAMES = new Map([
  [3, 'Plusquellec '],
  [5, 'Tohier 1'],
  [7, 'MARTEL'],
  [9, 'Le Gal'],
]);
const BRACKET_SPELLINGS: ReadonlyArray<readonly [string, number]> = [
  ['Compétition', 10],
  ['Compétion ', 2],
  ['Competition', 3],
  ['Compétiton', 1],
  ['compétiton', 1],
  ['Jeune', 12],
  ['Loisir', 27],
  ['loisir', 3],
  ['loisir ', 1],
];
const ATTENDANCE_VALUES = ['oui', 'Oui', 'oui ', '<oui', ''];
const BRACKET_PERMUTATION_STEP = 17;

interface SyntheticPlayer {
  readonly lastName: string;
  readonly firstName: string;
  readonly bracket: string;
  readonly timestamp: string;
  readonly phone: string;
  readonly email: string;
  readonly attendance: string;
}

/** Export de formulaire entièrement fictif qui reproduit les défauts d'un vrai export : virgules, graphies multiples, ligne vide, doublon. */
export function buildSyntheticFormExport(): string {
  const players = buildPlayers();
  const lines = players.map(toLine);
  lines.splice(BLANK_LINE_POSITION, 0, BLANK_LINE);
  return [HEADER_LINE, ...lines].join('\n');
}

function buildBracketValues(): string[] {
  const spelled = BRACKET_SPELLINGS.flatMap(([spelling, count]) =>
    Array.from({ length: count }, () => spelling),
  );
  const values = spelled.map(
    (_, index) => spelled[(index * BRACKET_PERMUTATION_STEP) % spelled.length] as string,
  );
  const source = values[DUPLICATE_SOURCE_POSITION] as string;
  const partnerIndex = values.findIndex(
    (value, index) =>
      value === source && index !== DUPLICATE_SOURCE_POSITION && index !== DUPLICATE_POSITION,
  );
  values[partnerIndex] = values[DUPLICATE_POSITION] as string;
  values[DUPLICATE_POSITION] = source;
  return values;
}

function formatTimestamp(position: number, extraMinutes: number): string {
  const totalMinutes = 20 * 60 + position * 3 + extraMinutes;
  const hours = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0');
  const minutes = String(totalMinutes % 60).padStart(2, '0');
  return `12/05/2026 ${hours}:${minutes}:00`;
}

function buildPlayer(position: number, bracket: string): SyntheticPlayer {
  const isTimestamped =
    position >= FIRST_TIMESTAMPED_POSITION && position <= LAST_TIMESTAMPED_POSITION;
  return {
    lastName:
      SPECIAL_LAST_NAMES.get(position) ?? (LAST_NAMES[position % LAST_NAMES.length] as string),
    firstName: FIRST_NAMES[
      (position + Math.floor(position / LAST_NAMES.length)) % FIRST_NAMES.length
    ] as string,
    bracket,
    timestamp: isTimestamped ? formatTimestamp(position, 0) : '',
    phone: `06 00 00 00 ${String(position).padStart(2, '0')}`,
    email: `joueur${position}@example.invalid`,
    attendance: ATTENDANCE_VALUES[position % ATTENDANCE_VALUES.length] as string,
  };
}

function buildPlayers(): SyntheticPlayer[] {
  const brackets = buildBracketValues();
  const players = Array.from({ length: PLAYER_COUNT }, (_, position) =>
    buildPlayer(position, brackets[position] as string),
  );
  const source = players[DUPLICATE_SOURCE_POSITION] as SyntheticPlayer;
  players[DUPLICATE_POSITION] = {
    ...source,
    timestamp: formatTimestamp(DUPLICATE_SOURCE_POSITION, 5),
  };
  return players;
}

function toLine(player: SyntheticPlayer): string {
  return [
    player.timestamp,
    player.lastName,
    player.firstName,
    player.phone,
    player.email,
    player.bracket,
    player.attendance,
    '',
    '',
  ].join(',');
}

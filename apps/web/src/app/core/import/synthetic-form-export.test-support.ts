const HEADER_LINE = 'Horodateur,Nom,Prénom,Téléphone,Courriel,Tableau,Présent,,';
const BLANK_LINE = ',,,,,,,,';

export const SYNTHETIC_PHONE_MARKER = '06 00 00 00';
export const SYNTHETIC_EMAIL_MARKER = '@example.invalid';
export const SYNTHETIC_EXISTING_BRACKETS = ['Compétition', 'Jeune', 'Loisir'];

const COMPETITION_SPELLINGS = [
  'Compétition',
  'Competition',
  'Compétiton',
  'compétiton',
  'Compétion',
];
const LEISURE_SPELLINGS = ['Loisir', 'loisir', 'loisir ', 'LOISIR'];
const YOUTH_SPELLINGS = ['Jeune', 'jeune'];
const LAST_NAMES = ['Arnaud', 'Barbier', 'Chevalier', 'Delmas', 'Esnault', 'Fabre'];
const FIRST_NAMES = ['Alix', 'Basile', 'Camille', 'Dorian', 'Eloïse', 'Fanny', 'Gaspard'];
const DUPLICATE_SOURCE_INDEX = 4;

function buildBracketValues(): string[] {
  return [
    ...COMPETITION_SPELLINGS.flatMap((spelling) => [spelling, spelling]),
    ...LEISURE_SPELLINGS.flatMap((spelling) => [spelling, spelling, spelling]),
    ...YOUTH_SPELLINGS.flatMap((spelling) => [spelling, spelling]),
  ];
}

function buildPlayerLine(index: number, bracket: string): string {
  const lastName = `${LAST_NAMES[index % LAST_NAMES.length]}${index}`;
  const firstName = FIRST_NAMES[index % FIRST_NAMES.length];
  const phone = `${SYNTHETIC_PHONE_MARKER} ${String(index).padStart(2, '0')}`;
  const email = `joueur${index}${SYNTHETIC_EMAIL_MARKER}`;
  return `12/05/2026 20:${String(index).padStart(2, '0')}:00,${lastName},${firstName},${phone},${email},${bracket},oui,,`;
}

/**
 * Export de formulaire entièrement fictif : virgules, 11 graphies pour 3 tableaux, une ligne
 * vide, un doublon (même joueur, tableau différent) et des colonnes de coordonnées.
 */
export function buildSyntheticFormExport(): { text: string; playerCount: number } {
  const lines = buildBracketValues().map((bracket, index) => buildPlayerLine(index, bracket));
  const duplicateSource = lines[DUPLICATE_SOURCE_INDEX] as string;
  const duplicate = duplicateSource.replace(/^[^,]*/, '12/05/2026 22:15:00');
  lines.splice(10, 0, BLANK_LINE);
  lines.push(duplicate.replace(/,[^,]*,oui,,$/, ',Jeune,oui,,'));
  return { text: [HEADER_LINE, ...lines].join('\n'), playerCount: lines.length - 2 };
}

/** Ligne prête à importer : joueur et noms des tableaux auxquels l'inscrire ; `lineNumber` est la ligne du fichier d'origine. */
export interface PlayerImportRow {
  readonly lineNumber: number;
  readonly lastName: string;
  readonly firstName: string;
  readonly rating: number;
  readonly bracketNames: readonly string[];
}

export type PlayerImportSyntaxErrorCode =
  'LAST_NAME_REQUIRED' | 'FIRST_NAME_REQUIRED' | 'RATING_INVALID';

export type DelimiterCharacter = ',' | ';' | '\t';

/** Enregistrement d'un fichier délimité ; `lineNumber` est la ligne physique où il commence (à partir de 1). */
export interface DelimitedRecord {
  readonly lineNumber: number;
  readonly cells: readonly string[];
}

export interface DelimitedTable {
  readonly delimiter: DelimiterCharacter;
  /** Tous les enregistrements non vides du texte (une ligne physique vide est ignorée), en-tête compris. */
  readonly records: readonly DelimitedRecord[];
}

export type ImportColumnRole =
  'LAST_NAME' | 'FIRST_NAME' | 'FULL_NAME' | 'RATING' | 'BRACKETS' | 'IGNORED';

export type FullNameOrder = 'FIRST_THEN_LAST' | 'LAST_THEN_FIRST';

/** Valeurs d'une colonne « tableau » qui désignent le même tableau (casse, accents, espaces, fautes de frappe). */
export interface BracketValueGroup {
  /** Clé stable du groupe : la plus fréquente de `memberKeys`. */
  readonly key: string;
  /** Libellé à afficher : la graphie la plus fréquente, sans espaces superflus. */
  readonly label: string;
  /** Valeurs normalisées (`normalizeImportKey`) de toutes les graphies du groupe. */
  readonly memberKeys: readonly string[];
  /** Graphies brutes distinctes, sans espaces superflus. */
  readonly rawValues: readonly string[];
  /** Nombre de cellules du fichier qui contiennent une de ces valeurs. */
  readonly cellCount: number;
  /** Nom d'un tableau existant qui correspond, `null` si aucun. */
  readonly suggestedBracketName: string | null;
}

export interface FormImportSettings {
  readonly hasHeaderRow: boolean;
  /** Un rôle par colonne du tableau (même longueur que la ligne la plus longue). */
  readonly columnRoles: readonly ImportColumnRole[];
  readonly fullNameOrder: FullNameOrder;
  /** Valeur normalisée d'une cellule « tableau » → nom du tableau ; `null` ou absente : pas d'inscription. */
  readonly bracketChoices: ReadonlyMap<string, string | null>;
  /** Lignes écartées par le juge-arbitre. */
  readonly excludedLineNumbers: ReadonlySet<number>;
}

export type FormImportLineStatus =
  'IMPORTED' | 'DUPLICATE_IGNORED' | 'EXCLUDED' | 'ERROR' | 'BLANK';

export interface FormImportLine {
  readonly lineNumber: number;
  readonly status: FormImportLineStatus;
  readonly lastName: string;
  readonly firstName: string;
  readonly rating: number;
  readonly bracketNames: readonly string[];
  /** Renseigné pour `ERROR`. */
  readonly errorCode: PlayerImportSyntaxErrorCode | null;
  /** Renseigné pour `DUPLICATE_IGNORED` : ligne conservée. */
  readonly keptLineNumber: number | null;
  /** Renseigné pour `DUPLICATE_IGNORED` : la ligne ignorée inscrivait à d'autres tableaux que la ligne conservée. */
  readonly hasDifferentBrackets: boolean;
}

export interface FormImportResult {
  /** Une entrée par enregistrement de données, dans l'ordre du fichier (l'en-tête est exclu). */
  readonly lines: readonly FormImportLine[];
  /** Lignes `IMPORTED`, prêtes pour l'import. */
  readonly rows: readonly PlayerImportRow[];
}

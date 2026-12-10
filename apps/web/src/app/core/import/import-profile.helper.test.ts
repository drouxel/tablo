import { describe, expect, it } from 'vitest';
import {
  type ImportProfile,
  type ImportProfileStorage,
  buildProfileStorageKey,
  loadImportProfile,
  saveImportProfile,
} from './import-profile.helper';

const PROFILE: ImportProfile = {
  columnRoles: ['LAST_NAME', 'FIRST_NAME', 'IGNORED', 'BRACKETS'],
  fullNameOrder: 'LAST_THEN_FIRST',
  bracketChoices: { competition: 'Compétition', loisir: null },
};

function createFakeStorage(initial: Record<string, string> = {}): ImportProfileStorage & {
  entries: Map<string, string>;
} {
  const entries = new Map(Object.entries(initial));
  return {
    entries,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => void entries.set(key, value),
  };
}

describe('import profile storage', () => {
  it('stores the profile under a key derived from the header signature', () => {
    const storage = createFakeStorage();

    saveImportProfile(storage, 'nom|prenom', PROFILE);

    expect([...storage.entries.keys()]).toEqual(['tablo.import-profile.nom|prenom']);
    expect(loadImportProfile(storage, 'nom|prenom')).toEqual(PROFILE);
    expect(loadImportProfile(storage, 'autre')).toBeNull();
  });

  it('ignores corrupted JSON and unexpected shapes', () => {
    const key = buildProfileStorageKey('s');

    expect(loadImportProfile(createFakeStorage({ [key]: '{not json' }), 's')).toBeNull();
    expect(loadImportProfile(createFakeStorage({ [key]: '42' }), 's')).toBeNull();
    expect(
      loadImportProfile(
        createFakeStorage({ [key]: JSON.stringify({ ...PROFILE, columnRoles: ['PHONE'] }) }),
        's',
      ),
    ).toBeNull();
    expect(
      loadImportProfile(
        createFakeStorage({ [key]: JSON.stringify({ ...PROFILE, bracketChoices: { a: 3 } }) }),
        's',
      ),
    ).toBeNull();
  });

  it('survives an unavailable or failing storage', () => {
    const failing: ImportProfileStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };

    expect(loadImportProfile(null, 's')).toBeNull();
    expect(loadImportProfile(failing, 's')).toBeNull();
    expect(() => saveImportProfile(failing, 's', PROFILE)).not.toThrow();
    expect(() => saveImportProfile(null, 's', PROFILE)).not.toThrow();
  });
});

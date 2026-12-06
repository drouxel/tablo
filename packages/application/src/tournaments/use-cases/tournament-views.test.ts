import { describe, expect, it } from 'vitest';
import { InvalidPublicBaseUrlError, TournamentNotFoundError } from '../errors';
import { InMemoryTournamentStore } from '../testing/fakes';
import { getTournamentAdminView, getTournamentPublicInfo } from './get-tournament-views';
import { updateTournamentPublicBaseUrl } from './update-tournament-public-base-url';

async function createStore() {
  const store = new InMemoryTournamentStore();
  await store.createWithTables({
    id: 'tournament-1',
    name: 'Tournoi',
    date: '2026-11-28',
    multiBracketPolicy: { kind: 'EXCLUSIVE_GROUPS' },
    scoreEntryMode: 'PAPER_SHEET',
    refereePinHash: 'hashed:2468',
    tableNumbers: [1, 2],
  });
  return store;
}

describe('getTournamentPublicInfo', () => {
  it('exposes neither the PIN nor the policy', async () => {
    const store = await createStore();

    const info = await getTournamentPublicInfo(store, 'tournament-1');

    expect(info).toEqual({
      id: 'tournament-1',
      name: 'Tournoi',
      date: '2026-11-28',
      tableCount: 2,
      scoreEntryMode: 'PAPER_SHEET',
    });
  });

  it('rejects an unknown tournament', async () => {
    const store = await createStore();

    await expect(getTournamentPublicInfo(store, 'unknown')).rejects.toThrow(
      TournamentNotFoundError,
    );
  });
});

describe('getTournamentAdminView', () => {
  it('falls back to the instance default base url', async () => {
    const store = await createStore();

    const view = await getTournamentAdminView(
      { tournamentReadPort: store, defaultPublicBaseUrl: 'http://192.168.1.50:3000' },
      'tournament-1',
    );

    expect(view).toMatchObject({
      publicBaseUrl: 'http://192.168.1.50:3000',
      isPublicBaseUrlCustomized: false,
      multiBracketPolicy: { kind: 'EXCLUSIVE_GROUPS' },
      tables: [
        { number: 1, status: 'LIBRE' },
        { number: 2, status: 'LIBRE' },
      ],
    });
  });

  it('reports no base url when neither a custom nor a default one exists', async () => {
    const store = await createStore();

    const view = await getTournamentAdminView(
      { tournamentReadPort: store, defaultPublicBaseUrl: undefined },
      'tournament-1',
    );

    expect(view.publicBaseUrl).toBeNull();
    expect(view.isPublicBaseUrlCustomized).toBe(false);
  });

  it('rejects an unknown tournament', async () => {
    const store = await createStore();

    await expect(
      getTournamentAdminView({ tournamentReadPort: store, defaultPublicBaseUrl: undefined }, 'x'),
    ).rejects.toThrow(TournamentNotFoundError);
  });
});

describe('updateTournamentPublicBaseUrl', () => {
  async function createDependencies() {
    const store = await createStore();
    return {
      store,
      dependencies: {
        tournamentReadPort: store,
        tournamentWritePort: store,
        defaultPublicBaseUrl: 'http://default:3000',
      },
    };
  }

  it('stores the normalized url and reports it as customized', async () => {
    const { dependencies } = await createDependencies();

    const view = await updateTournamentPublicBaseUrl(
      dependencies,
      'tournament-1',
      ' https://tournoi.monclub.fr/ ',
    );

    expect(view.publicBaseUrl).toBe('https://tournoi.monclub.fr');
    expect(view.isPublicBaseUrlCustomized).toBe(true);
  });

  it('resets to the instance default with null', async () => {
    const { dependencies } = await createDependencies();
    await updateTournamentPublicBaseUrl(dependencies, 'tournament-1', 'https://tournoi.monclub.fr');

    const view = await updateTournamentPublicBaseUrl(dependencies, 'tournament-1', null);

    expect(view.publicBaseUrl).toBe('http://default:3000');
    expect(view.isPublicBaseUrlCustomized).toBe(false);
  });

  it('rejects a value that is not an http url and keeps the previous one', async () => {
    const { store, dependencies } = await createDependencies();

    await expect(
      updateTournamentPublicBaseUrl(dependencies, 'tournament-1', 'monclub.fr'),
    ).rejects.toThrow(InvalidPublicBaseUrlError);
    expect(store.tournaments.get('tournament-1')?.publicBaseUrl).toBeNull();
  });

  it('rejects an unknown tournament', async () => {
    const { dependencies } = await createDependencies();

    await expect(
      updateTournamentPublicBaseUrl(dependencies, 'unknown', 'https://tournoi.monclub.fr'),
    ).rejects.toThrow(TournamentNotFoundError);
  });
});

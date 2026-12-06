import { LIVE_RECENT_CALL_DURATION_MILLISECONDS, type LiveMatch } from '@tablo/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FAKE_UNKNOWN_TOURNAMENT_ID } from '../../core/api/fake-tournament-api.test-support';
import {
  buildFakeLiveBracket,
  buildFakeLiveMatch,
  buildFakeLivePool,
  buildFakeLiveStanding,
  buildFakeLiveTable,
} from '../../core/live/fake-live-api.test-support';
import {
  buildFakeBracketTree,
  buildFakeRankingGroup,
} from '../../ui/bracket-tree/fake-bracket-tree.test-support';
import { LIVE_REFRESH_DEBOUNCE_MILLISECONDS } from '../../core/live/live.store';
import { LIVE_URL, usePublicRouteHarness } from '../../testing/public-route-harness.test-support';

const SECOND = 1_000;
const HEARTBEAT_STEP_MILLISECONDS = 10 * SECOND;
const SERVER_NOW_ISO = '2026-11-28T14:41:00.000Z';
const BOB_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f5101';
const DAVID_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f5102';
const WIDE_SCREEN_WIDTH = 1920;
const NARROW_SCREEN_WIDTH = 390;

const THREE_SETS = [
  { player1Points: 11, player2Points: 8 },
  { player1Points: 9, player2Points: 11 },
  { player1Points: 11, player2Points: 6 },
];

function buildBobVsDavid(overrides: Partial<LiveMatch> = {}): LiveMatch {
  return buildFakeLiveMatch({
    matchId: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f4101',
    tableNumber: 6,
    player1: { id: BOB_ID, displayName: 'Bob' },
    player2: { id: DAVID_ID, displayName: 'David' },
    ...overrides,
  });
}

function buildPools(count: number) {
  return Array.from({ length: count }, (_unused, index) =>
    buildFakeLivePool({
      poolId: `0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f60${String(index).padStart(2, '0')}`,
      name: `Poule ${String.fromCharCode(65 + index)}`,
    }),
  );
}

describe('live page', () => {
  const app = usePublicRouteHarness();
  let screenWidth = NARROW_SCREEN_WIDTH;

  function setScreenWidth(width: number): void {
    screenWidth = width;
  }

  function currentTab(): string {
    return app.query('.tab[aria-current="page"]').textContent?.trim() ?? '';
  }

  function carouselToggle(): HTMLButtonElement {
    return app.query<HTMLButtonElement>('.carousel-toggle');
  }

  function isCarouselActive(): boolean {
    return carouselToggle().getAttribute('aria-pressed') === 'true';
  }

  async function renderLive(query = ''): Promise<string> {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: screenWidth });
    return app.render(`${LIVE_URL}${query}`);
  }

  async function waitForRefresh(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, LIVE_REFRESH_DEBOUNCE_MILLISECONDS + 50));
    await app.settle();
  }

  async function advanceTime(milliseconds: number): Promise<void> {
    for (let elapsed = 0; elapsed < milliseconds; elapsed += HEARTBEAT_STEP_MILLISECONDS) {
      vi.advanceTimersByTime(Math.min(HEARTBEAT_STEP_MILLISECONDS, milliseconds - elapsed));
      app.eventSource.heartbeat(new Date().toISOString());
      await app.settle();
    }
  }

  function useSimulatedTime(): void {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date(SERVER_NOW_ISO));
    app.liveState.generatedAt = null;
  }

  beforeEach(() => {
    screenWidth = NARROW_SCREEN_WIDTH;
    app.liveState.tables = [buildFakeLiveTable(1), buildFakeLiveTable(2), buildFakeLiveTable(6)];
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
  });

  describe('header', () => {
    it('shows the tournament, its date, the update time and the connection state', async () => {
      const text = await renderLive();

      expect(text).toContain('Open de Printemps');
      expect(text).toContain('28 novembre 2026');
      expect(text).toMatch(/Mis à jour à \d{2}:\d{2}/);
      expect(app.query('app-connection-status')).toBeTruthy();
      expect(app.query('app-theme-toggle')).toBeTruthy();
      expect(document.documentElement.dataset['theme']).toBe('light');
    });

    it('shows a retryable error when the snapshot was never loaded', async () => {
      app.tournamentState.isOffline = true;
      expect(await renderLive()).toContain('Impossible de joindre le serveur. Réessayez.');

      app.tournamentState.isOffline = false;
      await app.clickButton('Réessayer');

      expect(app.pageText()).toContain('Libre');
    });

    it('shows the not-found page for an unknown tournament', async () => {
      expect(await app.render(`/t/${FAKE_UNKNOWN_TOURNAMENT_ID}/live`)).toContain(
        'Page introuvable',
      );
    });
  });

  describe('tables and calls', () => {
    it('shows a free table, the players of a running match and a score in validation', async () => {
      app.liveState.tables = [
        buildFakeLiveTable(1),
        buildFakeLiveTable(6, buildBobVsDavid()),
        buildFakeLiveTable(
          7,
          buildBobVsDavid({
            matchId: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f4102',
            status: 'A_VALIDER',
            sets: THREE_SETS,
          }),
        ),
      ];

      await renderLive();

      const cards = app.queryAll('.card');
      expect(cards).toHaveLength(3);
      expect(cards[0]?.textContent).toContain('Libre');
      expect(cards[1]?.textContent).toContain('Bob');
      expect(cards[1]?.textContent).toContain('David');
      expect(cards[1]?.textContent).toContain('Poule A · Tableau A');
      expect(cards[2]?.textContent).toContain('Score en validation');
      expect(cards[2]?.textContent).not.toMatch(/11|\b2 – 1\b/);
    });

    it('highlights only the matches called less than two minutes ago, with a text badge', async () => {
      const recentStart = new Date(Date.now() - 30 * SECOND).toISOString();
      const oldStart = new Date(Date.now() - 10 * 60 * SECOND).toISOString();
      app.liveState.tables = [
        buildFakeLiveTable(1, buildFakeLiveMatch({ startedAt: recentStart })),
        buildFakeLiveTable(
          2,
          buildFakeLiveMatch({
            matchId: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f4102',
            startedAt: oldStart,
          }),
        ),
      ];

      await renderLive();

      const [recentCard, oldCard] = app.queryAll('.card');
      expect(recentCard?.classList.contains('is-recent')).toBe(true);
      expect(recentCard?.textContent).toContain('Nouveau');
      expect(oldCard?.classList.contains('is-recent')).toBe(false);
      expect(oldCard?.textContent).not.toContain('Nouveau');
    });

    it('stops highlighting a call by itself when two minutes have passed', async () => {
      useSimulatedTime();
      const startedAt = new Date(Date.now() - 100 * SECOND).toISOString();
      app.liveState.tables = [buildFakeLiveTable(1, buildFakeLiveMatch({ startedAt }))];
      await renderLive();
      expect(app.query('.card').classList.contains('is-recent')).toBe(true);

      await advanceTime(LIVE_RECENT_CALL_DURATION_MILLISECONDS - 100 * SECOND - SECOND);
      expect(app.query('.card').classList.contains('is-recent')).toBe(true);

      await advanceTime(2 * SECOND);

      expect(app.query('.card').classList.contains('is-recent')).toBe(false);
      expect(app.pageText()).not.toContain('Nouveau');
    });

    it('measures the age of a call with the server clock, not the screen clock', async () => {
      useSimulatedTime();
      app.liveState.generatedAt = new Date(Date.now() + 10 * 60 * SECOND).toISOString();
      const startedAt = new Date(Date.now() + 10 * 60 * SECOND - 30 * SECOND).toISOString();
      app.liveState.tables = [buildFakeLiveTable(1, buildFakeLiveMatch({ startedAt }))];

      await renderLive();

      expect(app.query('.card').classList.contains('is-recent')).toBe(true);
    });
  });

  describe('real time', () => {
    it('shows "Bob" and "David" on table 6 without reloading when the match is assigned', async () => {
      await renderLive();
      app.eventSource.open();
      expect(app.queryAll('.card')[2]?.textContent).toContain('Libre');

      app.liveState.tables = [
        buildFakeLiveTable(1),
        buildFakeLiveTable(2),
        buildFakeLiveTable(6, buildBobVsDavid({ startedAt: new Date().toISOString() })),
      ];
      app.eventSource.dispatch('table-changed', JSON.stringify({ tableNumber: 6 }));
      await waitForRefresh();

      const tableSix = app.queryAll('.card')[2];
      expect(tableSix?.textContent).toContain('T06');
      expect(tableSix?.textContent).toContain('Bob');
      expect(tableSix?.textContent).toContain('David');
      expect(app.query('[aria-live="polite"].visually-hidden').textContent).toContain(
        'Table 6 : Bob contre David',
      );
    });

    it('reloads the pools and the brackets when a match or a bracket changes', async () => {
      await renderLive();
      await app.clickButton('Tableaux');
      expect(app.pageText()).toContain('Aucun tableau pour le moment.');

      app.liveState.brackets = [buildFakeLiveBracket({ playedMatchCount: 2 })];
      await app.announceBracketChange('bracket-1');
      await waitForRefresh();

      expect(app.pageText()).toContain('2 / 6');
    });

    it('shows a banner while the connection is lost and resynchronizes when it is back', async () => {
      app.liveState.tables = [
        buildFakeLiveTable(1, buildFakeLiveMatch()),
        buildFakeLiveTable(2, buildBobVsDavid({ tableNumber: 2 })),
      ];
      app.liveState.pools = [buildFakeLivePool({ isComplete: false })];
      await renderLive();
      app.eventSource.open();
      await app.settle();
      expect(app.pageText()).not.toContain('Connexion perdue');

      app.eventSource.failAndKeepRetrying();
      await app.settle();
      expect(app.pageText()).toContain('Connexion perdue.');

      app.liveState.tables = [buildFakeLiveTable(1), buildFakeLiveTable(2)];
      app.liveState.pools = [buildFakeLivePool({ isComplete: true })];
      app.eventSource.open();
      await waitForRefresh();

      expect(app.pageText()).not.toContain('Connexion perdue');
      expect(app.queryAll('.card').map((card) => card.textContent)).toEqual([
        expect.stringContaining('Libre'),
        expect.stringContaining('Libre'),
      ]);
      await app.clickButton('Poules');
      expect(app.pageText()).toContain('Terminée');
    });

    it('keeps showing the last snapshot when a refresh fails', async () => {
      await renderLive();
      app.tournamentState.isOffline = true;

      app.eventSource.dispatch('table-changed', JSON.stringify({ tableNumber: 1 }));
      await waitForRefresh();

      expect(app.queryAll('.card')).toHaveLength(3);
      expect(app.pageText()).not.toContain('Impossible de joindre le serveur');
    });
  });

  describe('pools view', () => {
    beforeEach(() => {
      const player3 = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f5103';
      app.liveState.pools = [
        buildFakeLivePool({
          isComplete: false,
          standings: [
            buildFakeLiveStanding({ rank: 1, displayName: 'Alice Durand', isTieUnresolved: true }),
            buildFakeLiveStanding({
              rank: 1,
              playerId: BOB_ID,
              displayName: 'Bob Martin',
              matchPoints: 3,
              wins: 1,
              losses: 1,
              setsWon: 3,
              setsLost: 5,
              isTieUnresolved: true,
            }),
          ],
          matches: [
            buildFakeLiveMatch({ status: 'TERMINE', sets: THREE_SETS, winnerId: BOB_ID }),
            buildFakeLiveMatch({
              matchId: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f4102',
              player1: { id: player3, displayName: 'Chloé Petit' },
              status: 'EN_COURS',
            }),
            buildFakeLiveMatch({
              matchId: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f4103',
              status: 'TERMINE',
              sets: null,
              forfeitedPlayerId: DAVID_ID,
              winnerId: BOB_ID,
            }),
          ],
        }),
      ];
    });

    it('does not flag a tie before any of the tied players has played', async () => {
      app.liveState.pools = [
        buildFakeLivePool({
          isComplete: false,
          standings: [
            buildFakeLiveStanding({
              rank: 1,
              displayName: 'Alice Durand',
              matchesPlayed: 0,
              matchPoints: 0,
              isTieUnresolved: true,
            }),
          ],
        }),
      ];
      await renderLive();
      await app.clickButton('Poules');

      expect(app.pageText()).toContain('Alice Durand');
      expect(app.pageText()).not.toContain('Égalité');
    });

    it('shows the standings of a provisional pool with its tie marker and results', async () => {
      await renderLive();
      await app.clickButton('Poules');

      const text = app.pageText();
      expect(text).toContain('Poule A');
      expect(text).toContain('Tableau A');
      expect(text).toContain('Provisoire');
      expect(text).toContain('Égalité');
      expect(text).toContain('Alice Durand');
      expect(text).toContain('+4');
      expect(text).toContain('\u22122');
      expect(text).toContain('1–1');
      expect(text).toContain('2 – 1');
      expect(text).toContain('En cours');
      expect(text).toContain('Forfait');
    });

    it('does not claim a provisional state once the pool is complete', async () => {
      app.liveState.pools = [buildFakeLivePool({ isComplete: true })];
      await renderLive();
      await app.clickButton('Poules');

      expect(app.pageText()).not.toContain('Provisoire');
      expect(app.pageText()).toContain('Terminée');
    });
  });

  describe('brackets view', () => {
    beforeEach(() => {
      app.liveState.brackets = [
        buildFakeLiveBracket({ playedMatchCount: 3, totalMatchCount: 12 }),
        buildFakeLiveBracket({
          id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f7002',
          name: 'Consolante',
          format: 'TABLEAU_DIRECT',
          status: 'BROUILLON',
          totalMatchCount: 0,
        }),
      ];
    });

    it('shows the name, the format, the status and the progress of an active bracket', async () => {
      await renderLive();
      await app.clickButton('Tableaux');

      const card = app.queryAll('.card')[0] as HTMLElement;
      expect(card.textContent).toContain('Tableau A');
      expect(card.textContent).toContain('Poules puis tableau');
      expect(card.textContent).toContain('En cours');
      expect(card.textContent).toContain('3 / 12');
      const progress = card.querySelector('[role="progressbar"]');
      expect(progress?.getAttribute('aria-valuenow')).toBe('3');
      expect(progress?.getAttribute('aria-valuemax')).toBe('12');
    });

    it('shows a bracket still open for registrations', async () => {
      await renderLive();
      await app.clickButton('Tableaux');

      const card = app.queryAll('.card')[1] as HTMLElement;
      expect(card.textContent).toContain('Consolante');
      expect(card.textContent).toContain('Tableau direct');
      expect(card.textContent).toContain('Inscriptions');
      expect(card.textContent).toContain('0 / 0');
    });
  });

  describe('bracket trees', () => {
    const bracketWithTree = (id: string, name: string) =>
      buildFakeLiveBracket({
        id,
        name,
        trees: [
          (() => {
            const tree = buildFakeBracketTree(11, { hasFullRanking: true });
            return {
              ...tree,
              nodes: [...tree.nodes, ...buildFakeRankingGroup('MAIN', 'L8', 'Places 5 à 8', 2, 5)],
            };
          })(),
        ],
      });

    it('shows the tree under the progress card of its bracket', async () => {
      app.liveState.brackets = [
        bracketWithTree('0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f7001', 'Tableau A'),
        buildFakeLiveBracket({ id: '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f7002', name: 'Tableau B' }),
      ];
      await renderLive();
      await app.clickButton('Tableaux');

      const cards = app.queryAll('app-live-brackets-view .card');
      expect(cards[0]?.querySelector('app-bracket-tree')).toBeTruthy();
      expect(cards[0]?.querySelector('[role="progressbar"]')).toBeTruthy();
      expect(cards[1]?.querySelector('app-bracket-tree')).toBeNull();
      expect(
        [...(cards[0]?.querySelectorAll('.round-title') ?? [])].map((title) => title.textContent),
      ).toEqual(['Barrage', 'Quarts de finale', 'Demi-finales', 'Finale']);
      expect(cards[0]?.querySelector('.group-title')?.textContent).toBe('Places 5 à 8');
      expect(app.query('app-bracket-tree').getAttribute('data-variant')).toBe('compact');
    });

    it('shows one bracket per carousel step, in screen typography', async () => {
      useSimulatedTime();
      app.liveState.tables = [];
      app.liveState.brackets = [
        bracketWithTree('0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f7001', 'Tableau A'),
        bracketWithTree('0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f7002', 'Tableau B'),
      ];
      setScreenWidth(WIDE_SCREEN_WIDTH);
      await renderLive('?intervalle=5');

      expect(currentTab()).toBe('Tableaux');
      expect(app.pageText()).toContain('Tableau A');
      expect(app.pageText()).not.toContain('Tableau B');
      expect(app.pageText()).toContain('Tableau 1 sur 2');
      expect(app.query('app-bracket-tree').getAttribute('data-variant')).toBe('screen');

      await advanceTime(5 * SECOND);
      expect(currentTab()).toBe('Tableaux');
      expect(app.pageText()).toContain('Tableau B');
      expect(app.pageText()).toContain('Tableau 2 sur 2');
    });
  });

  describe('navigation', () => {
    it('offers the three views as tabs and shows the tables first', async () => {
      await renderLive();

      expect(app.queryAll('.tab').map((tab) => tab.textContent?.trim())).toEqual([
        'Tables',
        'Poules',
        'Tableaux',
      ]);
      expect(currentTab()).toBe('Tables');
    });

    it('switches views with the tabs', async () => {
      app.liveState.pools = buildPools(1);
      app.liveState.brackets = [buildFakeLiveBracket()];
      await renderLive();

      await app.clickButton('Poules');
      expect(currentTab()).toBe('Poules');
      expect(app.queryAll('app-live-pools-view')).toHaveLength(1);

      await app.clickButton('Tableaux');
      expect(currentTab()).toBe('Tableaux');
      expect(app.queryAll('app-live-brackets-view')).toHaveLength(1);
      expect(app.queryAll('app-live-tables-view')).toHaveLength(0);
    });

    it('says when a view has nothing to show', async () => {
      await renderLive();

      await app.clickButton('Poules');

      expect(app.pageText()).toContain('Aucune poule en cours.');
    });
  });

  describe('automatic carousel', () => {
    beforeEach(() => {
      useSimulatedTime();
      app.liveState.pools = buildPools(1);
      app.liveState.brackets = [buildFakeLiveBracket()];
    });

    it('is on from the start on a wide screen', async () => {
      setScreenWidth(WIDE_SCREEN_WIDTH);
      await renderLive();
      expect(isCarouselActive()).toBe(true);
      expect(carouselToggle().textContent).toContain('Carrousel automatique');
    });

    it('is off from the start on a narrow screen', async () => {
      await renderLive();

      expect(isCarouselActive()).toBe(false);
      await advanceTime(60 * SECOND);
      expect(currentTab()).toBe('Tables');
    });

    it('shows each view for 15 seconds by default and loops', async () => {
      setScreenWidth(WIDE_SCREEN_WIDTH);
      await renderLive();
      expect(currentTab()).toBe('Tables');

      await advanceTime(14 * SECOND);
      expect(currentTab()).toBe('Tables');
      await advanceTime(SECOND);
      expect(currentTab()).toBe('Poules');
      await advanceTime(15 * SECOND);
      expect(currentTab()).toBe('Tableaux');
      await advanceTime(15 * SECOND);
      expect(currentTab()).toBe('Tables');
    });

    it.each([
      ['?intervalle=5', 5],
      ['?intervalle=1', 5],
      ['?intervalle=40', 40],
      ['?intervalle=9999', 120],
      ['?intervalle=abc', 15],
    ])('uses the duration of %s', async (query, expectedSeconds) => {
      setScreenWidth(WIDE_SCREEN_WIDTH);
      await renderLive(query);

      await advanceTime((expectedSeconds - 1) * SECOND);
      expect(currentTab()).toBe('Tables');
      await advanceTime(SECOND);
      expect(currentTab()).toBe('Poules');
    });

    it('skips the views without content', async () => {
      app.liveState.pools = [];
      setScreenWidth(WIDE_SCREEN_WIDTH);
      await renderLive('?intervalle=5');

      await advanceTime(5 * SECOND);

      expect(currentTab()).toBe('Tableaux');
    });

    it('shows the pools four per page, then moves on to the next view', async () => {
      app.liveState.pools = buildPools(6);
      setScreenWidth(WIDE_SCREEN_WIDTH);
      await renderLive('?intervalle=5');

      await advanceTime(5 * SECOND);
      expect(app.queryAll('app-live-pools-view .card')).toHaveLength(4);
      expect(app.pageText()).toContain('Page 1 sur 2');

      await advanceTime(5 * SECOND);
      expect(currentTab()).toBe('Poules');
      expect(app.queryAll('app-live-pools-view .card')).toHaveLength(2);
      expect(app.pageText()).toContain('Page 2 sur 2');

      await advanceTime(5 * SECOND);
      expect(currentTab()).toBe('Tableaux');
    });

    it('is suspended by a manual tab selection until it is turned back on', async () => {
      setScreenWidth(WIDE_SCREEN_WIDTH);
      await renderLive('?intervalle=5');

      await app.clickButton('Tableaux');
      expect(isCarouselActive()).toBe(false);
      await advanceTime(30 * SECOND);
      expect(currentTab()).toBe('Tableaux');

      carouselToggle().click();
      await app.settle();
      expect(isCarouselActive()).toBe(true);
      await advanceTime(5 * SECOND);
      expect(currentTab()).toBe('Tables');
    });

    it('can be paused and resumed with the toggle', async () => {
      setScreenWidth(WIDE_SCREEN_WIDTH);
      await renderLive('?intervalle=5');

      carouselToggle().click();
      await app.settle();
      await advanceTime(20 * SECOND);

      expect(isCarouselActive()).toBe(false);
      expect(currentTab()).toBe('Tables');
    });

    it('shows every pool on one page when the carousel is off', async () => {
      app.liveState.pools = buildPools(6);
      await renderLive();

      await app.clickButton('Poules');

      expect(app.queryAll('app-live-pools-view .card')).toHaveLength(6);
      expect(app.pageText()).not.toContain('Page 1 sur');
    });
  });
});

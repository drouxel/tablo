import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildFakeFinalPhase,
  buildFakeRanking,
} from '../../../core/api/fake-final-phase-api.test-support';
import {
  type FakeStartedBracket,
  addFakeStartedBracket,
} from '../../../core/api/fake-room-api.test-support';
import { addFakeBracket, addFakePlayer } from '../../../core/api/fake-roster-api.test-support';
import { ADMIN_URL, useAdminRouteHarness } from '../../../testing/admin-route-harness.test-support';

describe('bracket ranking and direct brackets', { timeout: 15_000 }, () => {
  const app = useAdminRouteHarness();
  const blobs: Blob[] = [];
  const downloads: string[] = [];
  let started: FakeStartedBracket;

  beforeEach(() => {
    blobs.length = 0;
    downloads.length = 0;
    Object.assign(URL, {
      createObjectURL: (blob: Blob) => {
        blobs.push(blob);
        return 'blob:fake';
      },
      revokeObjectURL: () => undefined,
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    started = addFakeStartedBracket(app.state.roster, {
      playerNames: [
        ['Lucas', 'Martin'],
        ['Paul', 'Bernard'],
      ],
    });
    app.state.finalPhase.phases.set(started.bracket.id, buildFakeFinalPhase());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows a provisional final ranking and downloads it as CSV or PDF', async () => {
    app.state.finalPhase.rankings.set(
      started.bracket.id,
      buildFakeRanking(started.bracket.id, 'Seniors M', { isComplete: false }),
    );

    const text = await app.render(`${ADMIN_URL}/tableaux/${started.bracket.id}`);

    expect(text).toContain('Classement final');
    expect(text).toContain('Provisoire');
    expect(text).toContain('3e–4e');
    await app.clickButton('CSV', 'app-bracket-ranking-panel');
    await app.clickButton('PDF', 'app-bracket-ranking-panel');
    for (let attempt = 0; attempt < 50 && downloads.length < 2; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(downloads).toEqual(['classement-seniors-m.csv', 'classement-seniors-m.pdf']);
    const bytes = new Uint8Array((await blobs[0]?.arrayBuffer()) ?? new ArrayBuffer(0));
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(await blobs[0]?.text()).toContain('Tableau;Section;Place;Joueur');
  });

  it('shows the pool ranking of a single pool bracket without a final phase', async () => {
    app.state.roster.brackets[0]!.format = 'POULE_UNIQUE';
    app.state.finalPhase.rankings.set(
      started.bracket.id,
      buildFakeRanking(started.bracket.id, 'Seniors M', {
        sections: [{ title: 'Poule', isComplete: true, entries: [] }],
      }),
    );

    const text = await app.render(`${ADMIN_URL}/tableaux/${started.bracket.id}`);

    expect(text).toContain('Classement final');
    expect(text).not.toContain('Phase finale');
    expect(app.requests.some((request) => request.path.endsWith('/final-phase'))).toBe(false);
  });

  it('does not offer a ranking before the bracket is started', async () => {
    const draft = addFakeBracket(app.state.roster, { name: 'Brouillon' });

    const text = await app.render(`${ADMIN_URL}/tableaux/${draft.id}`);

    expect(text).not.toContain('Classement final');
    expect(text).not.toContain('Phase finale');
  });

  describe('direct elimination', () => {
    it('launches the bracket and shows its tree once started', async () => {
      const direct = addFakeBracket(app.state.roster, {
        name: 'Tableau direct',
        format: 'TABLEAU_DIRECT',
        poolPhase: null,
      });
      addFakePlayer(app.state.roster, { bracketIds: [direct.id] });
      app.state.finalPhase.phases.set(direct.id, buildFakeFinalPhase({ isGenerated: true }));
      app.state.finalPhase.rankings.set(direct.id, buildFakeRanking(direct.id, 'Tableau direct'));
      await app.render(`${ADMIN_URL}/tableaux/${direct.id}`);
      expect(app.pageText()).not.toContain('Phase finale');

      await app.clickButton('Lancer le tableau');
      await app.clickButton('Lancer le tableau', '[role="dialog"]');

      expect(app.requests.some((request) => request.path.endsWith(`/${direct.id}/start`))).toBe(
        true,
      );
      expect(app.pageText()).toContain('Tableau lancé.');
      expect(app.pageText()).toContain('Phase finale');
      expect(app.pageText()).not.toContain('Générer le tableau final');
      expect(app.pageText()).toContain('Classement final');
    });
  });
});

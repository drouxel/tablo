import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFakeRanking } from '../../../core/api/fake-final-phase-api.test-support';
import { addFakeStartedBracket } from '../../../core/api/fake-room-api.test-support';
import { ADMIN_URL, useAdminRouteHarness } from '../../../testing/admin-route-harness.test-support';

describe('Classements page', { timeout: 15_000 }, () => {
  const app = useAdminRouteHarness();
  const blobs: Blob[] = [];
  const downloads: string[] = [];

  function seedRankings(): void {
    const seniors = addFakeStartedBracket(app.state.roster, {
      name: 'Seniors M',
      playerNames: [
        ['Lucas', 'Martin'],
        ['Paul', 'Bernard'],
      ],
    });
    const dames = addFakeStartedBracket(app.state.roster, {
      name: 'Dames',
      playerNames: [
        ['Léa', 'Roux'],
        ['Zoé', 'Blanc'],
      ],
    });
    app.state.finalPhase.rankings.set(
      seniors.bracket.id,
      buildFakeRanking(seniors.bracket.id, 'Seniors M'),
    );
    app.state.finalPhase.rankings.set(
      dames.bracket.id,
      buildFakeRanking(dames.bracket.id, 'Dames', { isComplete: false }),
    );
  }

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
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function waitForDownloads(count: number): Promise<void> {
    for (let attempt = 0; attempt < 50 && downloads.length < count; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  it('lists the ranking of every bracket with single and tied places', async () => {
    seedRankings();

    const text = await app.render(`${ADMIN_URL}/classements`);

    expect(text).toContain('Seniors M');
    expect(text).toContain('Dames');
    expect(text).toContain('Tableau principal');
    expect(text).toContain('Lucas Martin');
    expect(app.queryAll('.place').map((place) => place.textContent?.trim())).toContain('3e–4e');
    expect(app.queryAll('.place').map((place) => place.textContent?.trim())).toContain('1');
    expect(app.queryAll('.provisional')).toHaveLength(1);
    expect(app.query('nav a[aria-current="page"]').textContent).toContain('Classements');
  });

  it('explains that there is nothing to rank yet', async () => {
    const text = await app.render(`${ADMIN_URL}/classements`);

    expect(text).toContain('Aucun classement pour le moment');
    expect(text).not.toContain('Tout exporter');
  });

  it('exports the whole tournament as a CSV file built in the browser', async () => {
    seedRankings();
    await app.render(`${ADMIN_URL}/classements`);

    await app.clickButton('Tout exporter en CSV');
    await waitForDownloads(1);

    expect(downloads).toEqual(['classement-tournoi.csv']);
    const text = await blobs[0]?.text();
    expect(text).toContain('Tableau;Section;Place;Joueur');
    expect(text).toContain('Dames;Tableau principal;3e–4e;Hugo Durand');
    expect(app.requests.filter((request) => request.path.includes('export'))).toEqual([]);
  });

  it('exports the ranking of one bracket as a PDF', async () => {
    seedRankings();
    await app.render(`${ADMIN_URL}/classements`);

    await app.clickLabelled('Exporter le classement de Seniors M en PDF');
    await waitForDownloads(1);

    expect(downloads).toEqual(['classement-seniors-m.pdf']);
    const bytes = new Uint8Array((await blobs[0]?.arrayBuffer()) ?? new ArrayBuffer(0));
    const pdf = String.fromCharCode(...bytes);
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdf).toContain('Open de Printemps');
    expect(pdf).toContain('(Lucas Martin) Tj');
  });

  it('reloads the rankings when the room changes', async () => {
    seedRankings();
    await app.render(`${ADMIN_URL}/classements`);
    const rankingRequests = () =>
      app.requests.filter((request) => request.path.endsWith('/admin/rankings')).length;
    const before = rankingRequests();

    app.adminStream.lastConnection().emit('room-changed', {});
    await new Promise((resolve) => setTimeout(resolve, 400));
    await app.settle();

    expect(rankingRequests()).toBeGreaterThan(before);
  });
});

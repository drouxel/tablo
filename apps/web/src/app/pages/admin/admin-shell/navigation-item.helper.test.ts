import { describe, expect, it } from 'vitest';
import { buildNavigationItems } from './navigation-item.helper';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';
const ADMIN_PATH = `/t/${TOURNAMENT_ID}/admin`;

function activeLabels(currentUrl: string): string[] {
  return buildNavigationItems(TOURNAMENT_ID, currentUrl, null)
    .filter((item) => item.isActive)
    .map((item) => item.label);
}

describe('buildNavigationItems', () => {
  it('offers the room, the brackets, the players and the settings', () => {
    const items = buildNavigationItems(TOURNAMENT_ID, ADMIN_PATH, null);

    expect(items.map((item) => item.label)).toEqual([
      'Salle',
      'Tableaux',
      'Joueurs',
      'Classements',
      'Réglages',
    ]);
    expect(items.map((item) => item.path)).toEqual([
      ADMIN_PATH,
      `${ADMIN_PATH}/tableaux`,
      `${ADMIN_PATH}/joueurs`,
      `${ADMIN_PATH}/classements`,
      `${ADMIN_PATH}/reglages`,
    ]);
  });

  it('shows the player count on the players entry only', () => {
    const items = buildNavigationItems(TOURNAMENT_ID, ADMIN_PATH, 184);

    expect(items.map((item) => item.count)).toEqual([null, null, 184, null, null]);
  });

  it('marks the room as active on the admin root', () => {
    expect(activeLabels(ADMIN_PATH)).toEqual(['Salle']);
    expect(activeLabels(`${ADMIN_PATH}/`)).toEqual(['Salle']);
    expect(activeLabels(`${ADMIN_PATH}?refresh=1#top`)).toEqual(['Salle']);
  });

  it('marks the settings as active on their page only', () => {
    expect(activeLabels(`${ADMIN_PATH}/reglages`)).toEqual(['Réglages']);
  });

  it('keeps the brackets and the players active on their sub pages', () => {
    expect(activeLabels(`${ADMIN_PATH}/tableaux`)).toEqual(['Tableaux']);
    expect(activeLabels(`${ADMIN_PATH}/tableaux/nouveau`)).toEqual(['Tableaux']);
    expect(activeLabels(`${ADMIN_PATH}/tableaux/0190a1b2/modifier`)).toEqual(['Tableaux']);
    expect(activeLabels(`${ADMIN_PATH}/joueurs`)).toEqual(['Joueurs']);
  });

  it('marks nothing on another page', () => {
    expect(activeLabels(`${ADMIN_PATH}/qr-codes`)).toEqual([]);
    expect(activeLabels(`${ADMIN_PATH}/joueurs-anciens`)).toEqual([]);
  });
});

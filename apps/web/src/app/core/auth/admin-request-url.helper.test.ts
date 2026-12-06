import { describe, expect, it } from 'vitest';
import { parseAdminRequestUrl } from './admin-request-url.helper';

const TOURNAMENT_ID = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';

describe('parseAdminRequestUrl', () => {
  it.each([
    `/api/t/${TOURNAMENT_ID}/admin/tournament`,
    `/api/t/${TOURNAMENT_ID}/admin/settings?x=1`,
    `http://localhost:3000/api/t/${TOURNAMENT_ID}/admin/tournament`,
  ])('targets the tournament of %s', (url) => {
    expect(parseAdminRequestUrl(url)).toEqual({ tournamentId: TOURNAMENT_ID });
  });

  it.each([
    `/api/t/${TOURNAMENT_ID}/admin/login`,
    `/api/t/${TOURNAMENT_ID}/admin`,
    `/api/t/${TOURNAMENT_ID}`,
    `/api/t/${TOURNAMENT_ID}/events/public`,
    '/api/tournaments',
    '/api/instance',
    `/t/${TOURNAMENT_ID}/admin/tournament`,
  ])('ignores %s', (url) => {
    expect(parseAdminRequestUrl(url)).toBeNull();
  });
});

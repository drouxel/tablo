import { describe, expect, it } from 'vitest';
import { describeConnectionStatus } from './connection-status.helper';

describe('describeConnectionStatus', () => {
  it.each([
    ['connecting', 'Connexion en cours', 'neutral', false],
    ['connected', 'Connecté', 'success', false],
    ['reconnecting', 'Reconnexion', 'warning', true],
  ] as const)('describes %s', (status, label, tone, isLinkLost) => {
    expect(describeConnectionStatus(status)).toEqual({ label, tone, isLinkLost });
  });
});

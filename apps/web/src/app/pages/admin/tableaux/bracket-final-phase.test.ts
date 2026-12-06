import type { BracketTree, FinalPhase } from '@tablo/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildFakeFinalPhase,
  buildFakePoolRanking,
  buildFakeStanding,
} from '../../../core/api/fake-final-phase-api.test-support';
import {
  type FakeStartedBracket,
  addFakeStartedBracket,
} from '../../../core/api/fake-room-api.test-support';
import { buildFakeEntityId } from '../../../core/api/fake-roster-api.test-support';
import {
  buildFakeTreeMatch,
  buildFakeTreeNode,
} from '../../../ui/bracket-tree/fake-bracket-tree.test-support';
import { ADMIN_URL, useAdminRouteHarness } from '../../../testing/admin-route-harness.test-support';

const WINNING_SETS = [
  { player1Points: 11, player2Points: 7 },
  { player1Points: 11, player2Points: 6 },
  { player1Points: 11, player2Points: 8 },
];
const PLAYER_NAMES = [
  ['Lucas', 'Martin'],
  ['Paul', 'Bernard'],
  ['Hugo', 'Durand'],
  ['Adam', 'Petit'],
] as const;

describe('bracket final phase', { timeout: 15_000 }, () => {
  const app = useAdminRouteHarness();
  let started: FakeStartedBracket;
  let bracketUrl: string;

  function standings() {
    return started.players.map((player, index) =>
      buildFakeStanding(player.id, `${player.firstName} ${player.lastName}`, {
        rank: index + 1,
        matchPoints: 6 - index,
        wins: 3 - index,
        losses: index,
        setsWon: 9 - index * 2,
        setsLost: index * 2,
      }),
    );
  }

  function buildTree(): BracketTree {
    const [first, second] = started.players;
    return {
      tree: 'MAIN',
      hasFullRanking: false,
      entrantCount: 2,
      isComplete: false,
      nodes: [
        buildFakeTreeNode({
          match: buildFakeTreeMatch({
            matchId: started.matches[0]?.id ?? '',
            status: 'TERMINE',
            player1: { id: first?.id ?? '', displayName: 'Lucas Martin' },
            player2: { id: second?.id ?? '', displayName: 'Paul Bernard' },
            sets: WINNING_SETS,
            winnerId: first?.id ?? null,
          }),
        }),
      ],
    };
  }

  function seedPhase(overrides: Partial<FinalPhase> = {}): void {
    app.state.finalPhase.phases.set(
      started.bracket.id,
      buildFakeFinalPhase({
        canGenerate: true,
        pools: [buildFakePoolRanking(started.pool.id, standings())],
        ...overrides,
      }),
    );
  }

  function requestsTo(method: string, suffix: string) {
    return app.requests.filter(
      (request) => request.method === method && request.path.endsWith(suffix),
    );
  }

  beforeEach(() => {
    started = addFakeStartedBracket(app.state.roster, { playerNames: PLAYER_NAMES });
    bracketUrl = `${ADMIN_URL}/tableaux/${started.bracket.id}`;
  });

  it('shows the provisional pool rankings with their tie marker', async () => {
    const rows = standings();
    rows[1] = { ...rows[1]!, isTieUnresolved: true };
    rows[2] = { ...rows[2]!, isTieUnresolved: true };
    seedPhase({
      pools: [buildFakePoolRanking(started.pool.id, rows, { isComplete: false })],
      canGenerate: false,
      blockers: ['POOLS_NOT_FINISHED', 'UNRESOLVED_TIES'],
    });

    const text = await app.render(bracketUrl);

    expect(text).toContain('Phase finale');
    expect(text).toContain('Poule A');
    expect(text).toContain('Lucas Martin');
    expect(text).toContain('+9');
    expect(text).toContain('3–0');
    expect(app.queryAll('.tie-marker')).toHaveLength(2);
  });

  it('disables the generation and shows the reasons while the pools are not ready', async () => {
    seedPhase({ canGenerate: false, blockers: ['POOLS_NOT_FINISHED', 'UNRESOLVED_TIES'] });

    await app.render(bracketUrl);

    const button = app.queryAll<HTMLButtonElement>('.generate button')[0];
    expect(button?.textContent).toContain('Générer le tableau final');
    expect(button?.disabled).toBe(true);
    const reasons = app.query('#final-phase-blockers').textContent ?? '';
    expect(reasons).toContain('Poules non terminées');
    expect(reasons).toContain('Égalités à trancher');
    expect(button?.getAttribute('aria-describedby')).toBe('final-phase-blockers');
  });

  it('generates the final bracket and shows its tree', async () => {
    seedPhase();
    app.state.finalPhase.generatedPhases.set(
      started.bracket.id,
      buildFakeFinalPhase({ isGenerated: true, trees: [buildTree()] }),
    );
    await app.render(bracketUrl);

    await app.clickButton('Générer le tableau final');

    expect(requestsTo('POST', '/final-phase')).toHaveLength(1);
    expect(app.pageText()).toContain('Tableau final généré.');
    expect(app.queryAll('app-bracket-tree')).toHaveLength(1);
    expect(app.pageText()).toContain('Annuler le tableau final');
    expect(app.pageText()).not.toContain('Générer le tableau final');
  });

  it('explains why the generation was refused by the server', async () => {
    seedPhase();
    app.state.finalPhase.generateRefusal = {
      status: 409,
      body: { error: 'FINAL_PHASE_NOT_READY', blockers: ['UNRESOLVED_TIES'] },
    };
    await app.render(bracketUrl);

    await app.clickButton('Générer le tableau final');

    expect(app.pageText()).toContain('égalités à trancher');
    expect(app.queryAll('app-bracket-tree')).toHaveLength(0);
  });

  describe('cancelling the final bracket', () => {
    beforeEach(() => {
      seedPhase({ isGenerated: true, canGenerate: false, trees: [buildTree()] });
    });

    it('asks for a confirmation then removes the tree', async () => {
      await app.render(bracketUrl);

      await app.clickButton('Annuler le tableau final');
      expect(requestsTo('DELETE', '/final-phase')).toHaveLength(0);
      await app.clickButton('Annuler le tableau final', '[role="dialog"]');

      expect(requestsTo('DELETE', '/final-phase')).toHaveLength(1);
      expect(app.pageText()).toContain('Tableau final annulé.');
      expect(app.queryAll('app-bracket-tree')).toHaveLength(0);
    });

    it('keeps the tree when the confirmation is dismissed', async () => {
      await app.render(bracketUrl);
      await app.clickButton('Annuler le tableau final');

      await app.clickButton('Annuler', '[role="dialog"]');

      expect(requestsTo('DELETE', '/final-phase')).toHaveLength(0);
      expect(app.queryAll('app-bracket-tree')).toHaveLength(1);
    });

    it('reports a refusal because a match has started', async () => {
      app.state.finalPhase.resetRefusal = {
        status: 409,
        body: { error: 'FINAL_PHASE_RESET_REFUSED' },
      };
      await app.render(bracketUrl);
      await app.clickButton('Annuler le tableau final');

      await app.clickButton('Annuler le tableau final', '[role="dialog"]');

      expect(app.query('[role="dialog"]').textContent).toContain('des matchs ont déjà commencé');
      expect(app.queryAll('app-bracket-tree')).toHaveLength(1);
    });
  });

  describe('resolving a tie', () => {
    function tiedPhase(): void {
      const [, second, third] = started.players;
      const rows = standings().map((row) =>
        row.playerId === second?.id || row.playerId === third?.id
          ? { ...row, isTieUnresolved: true }
          : row,
      );
      seedPhase({
        canGenerate: false,
        blockers: ['UNRESOLVED_TIES'],
        pools: [
          buildFakePoolRanking(started.pool.id, rows, {
            unresolvedTieGroups: [[second?.id ?? '', third?.id ?? '']],
            tieOrder: [buildFakeEntityId(777)],
          }),
        ],
      });
    }

    function dialogNames(): string[] {
      return app.queryAll('[role="dialog"] .player .name').map((name) => name.textContent ?? '');
    }

    it('orders the tied players with keyboard accessible buttons and saves the order', async () => {
      tiedPhase();
      await app.render(bracketUrl);

      await app.clickButton('Trancher une égalité');
      expect(dialogNames()).toEqual(['Paul Bernard', 'Hugo Durand']);
      await app.clickLabelled('Monter Hugo Durand');
      expect(dialogNames()).toEqual(['Hugo Durand', 'Paul Bernard']);
      expect(app.query<HTMLButtonElement>('[aria-label="Monter Hugo Durand"]').disabled).toBe(true);
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Descendre Hugo Durand');
      await app.clickButton('Enregistrer l’ordre');

      const [request] = app.state.finalPhase.tieOrderRequests;
      expect(request?.poolId).toBe(started.pool.id);
      expect(request?.playerIds).toEqual([
        buildFakeEntityId(777),
        started.players[2]?.id,
        started.players[1]?.id,
      ]);
      expect(app.pageText()).toContain('Égalité tranchée.');
      expect(app.queryAll('[role="dialog"]')).toHaveLength(0);
    });

    it('shows the refusal of the server and keeps the dialog open', async () => {
      tiedPhase();
      app.state.finalPhase.tieOrderRefusal = {
        status: 400,
        body: { error: 'POOL_TIE_ORDER_INVALID' },
      };
      await app.render(bracketUrl);
      await app.clickButton('Trancher une égalité');

      await app.clickButton('Enregistrer l’ordre');

      expect(app.query('[role="dialog"]').textContent).toContain('Cet ordre ne convient pas');
    });

    it('cancels without saving', async () => {
      tiedPhase();
      await app.render(bracketUrl);
      await app.clickButton('Trancher une égalité');

      await app.clickButton('Annuler', '[role="dialog"]');

      expect(app.state.finalPhase.tieOrderRequests).toEqual([]);
      expect(app.queryAll('[role="dialog"]')).toHaveLength(0);
    });
  });

  describe('correcting a result', () => {
    const AFFECTED = [
      { matchId: buildFakeEntityId(801), label: 'Demi-finale 1', playersLabel: 'Lucas – Hugo' },
    ];
    const NEW_SCORE_FIELDS = ['11', '3', '11', '4', '11', '5'];

    function finishPlayed(): void {
      const target = started.matches[0];
      Object.assign(target ?? {}, {
        status: 'TERMINE',
        sets: WINNING_SETS,
        winnerId: target?.player1Id,
        finishedAt: '2026-11-28T14:30:00.000Z',
      });
    }

    async function submitNewScore(): Promise<void> {
      const fields = app.queryAll<HTMLInputElement>('[role="dialog"] input');
      for (const [index, value] of NEW_SCORE_FIELDS.entries()) {
        const field = fields[index];
        field!.value = value;
        field!.dispatchEvent(new Event('input', { bubbles: true }));
      }
      await app.clickButton('Enregistrer la correction', '[role="dialog"]');
    }

    function correctionBodies() {
      return requestsTo('POST', '/correct').map((request) => request.body);
    }

    beforeEach(async () => {
      finishPlayed();
      seedPhase({ isGenerated: true, canGenerate: false, trees: [buildTree()] });
      await app.render(bracketUrl);
    });

    it('opens the correction dialog when a played match of the tree is selected', async () => {
      const treeNode = buildTree().nodes[0];

      await app.emit('app-bracket-tree', 'nodeSelected', { tree: 'MAIN', node: treeNode });

      expect(app.query('[role="dialog"]').textContent).toContain('Corriger le score');
      expect(app.query('[role="dialog"]').textContent).toContain('Lucas Martin');
    });

    it('ignores a selected match that cannot be corrected', async () => {
      const treeNode = buildTree().nodes[0];
      const pending = {
        ...treeNode,
        match: { ...treeNode?.match, status: 'EN_COURS', sets: null },
      };

      await app.emit('app-bracket-tree', 'nodeSelected', { tree: 'MAIN', node: pending });

      expect(app.queryAll('[role="dialog"]')).toHaveLength(0);
    });

    it('refuses the correction and lists the blocking matches', async () => {
      app.state.finalPhase.correctionGate.blockingMatches = AFFECTED;
      await app.emit('app-bracket-tree', 'nodeSelected', {
        tree: 'MAIN',
        node: buildTree().nodes[0],
      });

      await submitNewScore();

      const dialog = app.query('[role="dialog"]').textContent ?? '';
      expect(dialog).toContain('Correction impossible');
      expect(dialog).toContain('Demi-finale 1');
      expect(dialog).not.toContain('Corriger et effacer ces résultats');
    });

    it('asks for a confirmation before erasing the following results, then confirms', async () => {
      app.state.finalPhase.correctionGate.invalidatedMatches = AFFECTED;
      await app.emit('app-bracket-tree', 'nodeSelected', {
        tree: 'MAIN',
        node: buildTree().nodes[0],
      });
      await submitNewScore();
      expect(app.query('[role="dialog"]').textContent).toContain('Demi-finale 1');
      expect(correctionBodies()).toHaveLength(1);
      expect(correctionBodies()[0]).not.toHaveProperty('confirmInvalidation');

      await app.clickButton('Corriger et effacer ces résultats', '[role="dialog"]');

      expect(correctionBodies()).toHaveLength(2);
      expect(correctionBodies()[1]).toMatchObject({ confirmInvalidation: true });
      expect(app.queryAll('[role="dialog"]')).toHaveLength(0);
      expect(app.pageText()).toContain('Score corrigé.');
    });

    it('asks to cancel the final bracket first when correcting a pool match', async () => {
      const poolMatch = started.matches[0];
      app.state.finalPhase.correctionGate.isFinalPhaseGenerated = true;
      expect(poolMatch?.poolId).toBe(started.pool.id);
      await app.clickButton('Corriger', '.pool .match');

      await submitNewScore();

      expect(app.query('[role="dialog"]').textContent).toContain(
        "Annulez d'abord le tableau final",
      );
    });
  });
});

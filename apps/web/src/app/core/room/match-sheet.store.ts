import { Injectable, inject, signal } from '@angular/core';
import type { Player } from '@tablo/contracts';
import { DEFAULT_SETS_TO_WIN } from '@tablo/domain';
import { BracketApiService } from '../brackets/bracket-api.service';
import { PlayerApiService } from '../players/player-api.service';
import { type SheetMatchSource, selectSheetSources } from './match-sheet.helper';
import { RoomApiService } from './room-api.service';

export type MatchSheetStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Charge les données des feuilles de match : matchs demandés, règles des tableaux et noms des joueurs. */
@Injectable()
export class MatchSheetStore {
  private readonly roomApi = inject(RoomApiService);
  private readonly bracketApi = inject(BracketApiService);
  private readonly playerApi = inject(PlayerApiService);
  private readonly statusState = signal<MatchSheetStatus>('idle');
  private readonly sourcesState = signal<readonly SheetMatchSource[]>([]);
  private readonly missingState = signal<readonly string[]>([]);
  private readonly playersState = signal<ReadonlyMap<string, Player>>(new Map());

  readonly status = this.statusState.asReadonly();
  readonly sources = this.sourcesState.asReadonly();
  readonly missingMatchIds = this.missingState.asReadonly();
  readonly playersById = this.playersState.asReadonly();

  /** Charge les matchs demandés ; sans identifiant, les matchs en cours. */
  async load(tournamentId: string, requestedMatchIds: readonly string[]): Promise<void> {
    this.statusState.set('loading');
    const [roomResult, playersResult] = await Promise.all([
      this.roomApi.getRoom(tournamentId),
      this.playerApi.list(tournamentId),
    ]);
    if (!roomResult.isOk) {
      this.statusState.set('error');
      return;
    }
    const selection = selectSheetSources(roomResult.value, requestedMatchIds);
    this.playersState.set(
      new Map(
        (playersResult.isOk ? playersResult.value.players : []).map((player) => [
          player.id,
          player,
        ]),
      ),
    );
    this.sourcesState.set(await this.completeRules(tournamentId, selection.sources));
    this.missingState.set(selection.missingMatchIds);
    this.statusState.set('ready');
  }

  private async completeRules(
    tournamentId: string,
    sources: readonly SheetMatchSource[],
  ): Promise<SheetMatchSource[]> {
    const bracketIds = [
      ...new Set(sources.filter((source) => source.setsToWin === null).map((s) => s.bracketId)),
    ];
    const setsToWinByBracketId = new Map<string, number>();
    await Promise.all(
      bracketIds.map(async (bracketId) => {
        const result = await this.bracketApi.get(tournamentId, bracketId);
        if (result.isOk) {
          setsToWinByBracketId.set(bracketId, result.value.bracket.setsToWin);
        }
      }),
    );
    return sources.map((source) => ({
      ...source,
      setsToWin:
        source.setsToWin ?? setsToWinByBracketId.get(source.bracketId) ?? DEFAULT_SETS_TO_WIN,
    }));
  }
}

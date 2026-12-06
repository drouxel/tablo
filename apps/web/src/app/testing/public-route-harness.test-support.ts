import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, vi } from 'vitest';
import { appConfig } from '../app.config';
import { type FakeApiRequest, installFakeFetch } from '../core/api/fake-fetch.test-support';
import {
  FAKE_TOURNAMENT_ID,
  type FakeTournamentApiState,
  createFakeTournamentApiState,
} from '../core/api/fake-tournament-api.test-support';
import {
  type FakeLiveState,
  createFakeLiveApi,
  createFakeLiveState,
} from '../core/live/fake-live-api.test-support';
import {
  type FakePublicMatchState,
  createFakePublicMatchApi,
  createFakePublicMatchState,
} from '../core/public-match/fake-public-match-api.test-support';
import { EVENT_SOURCE_FACTORY } from '../core/realtime/event-source-factory.token';
import {
  type FakeEventSource,
  createFakeEventSourceFactory,
} from '../core/realtime/fake-event-source.test-support';

export const TABLE_URL = `/t/${FAKE_TOURNAMENT_ID}/table/2`;
export const LIVE_URL = `/t/${FAKE_TOURNAMENT_ID}/live`;
const SETTLE_PASSES = 6;

export interface PublicRouteHarness {
  readonly tournamentState: FakeTournamentApiState;
  readonly matchState: FakePublicMatchState;
  readonly liveState: FakeLiveState;
  readonly requests: FakeApiRequest[];
  readonly eventSource: FakeEventSource;
  render(url: string): Promise<string>;
  settle(): Promise<void>;
  pageText(): string;
  currentUrl(): string;
  query<TElement extends HTMLElement>(selector: string): TElement;
  queryAll<TElement extends HTMLElement>(selector: string): TElement[];
  typeInto(selector: string, value: string): Promise<void>;
  enterSet(setNumber: number, player1Points: string, player2Points: string): Promise<void>;
  clickButton(label: string): Promise<void>;
  submitForm(): Promise<void>;
  announceTableChange(tableNumber: number): Promise<void>;
  announceMatchChange(matchId: string): Promise<void>;
  announceBracketChange(bracketId: string): Promise<void>;
}

/** Prépare l'application complète sur une API publique simulée, sans session de juge-arbitre. */
export function usePublicRouteHarness(): PublicRouteHarness {
  let harness: RouterTestingHarness;
  let tournamentState = createFakeTournamentApiState();
  let matchState = createFakePublicMatchState();
  let liveState = createFakeLiveState();
  let requests: FakeApiRequest[] = [];
  let eventSources: FakeEventSource[] = [];

  async function settle(): Promise<void> {
    for (let pass = 0; pass < SETTLE_PASSES; pass += 1) {
      TestBed.tick();
      await harness.fixture.whenStable();
      await (vi.isFakeTimers()
        ? new Promise((resolve) => setImmediate(resolve))
        : new Promise((resolve) => setTimeout(resolve, 0)));
    }
  }

  function normalizeText(text: string | null): string {
    return (text ?? '').replace(/\s+/g, ' ').trim();
  }

  function queryAll<TElement extends HTMLElement>(selector: string): TElement[] {
    return [...document.querySelectorAll<TElement>(selector)];
  }

  function query<TElement extends HTMLElement>(selector: string): TElement {
    const element = document.querySelector<TElement>(selector);
    if (element === null) {
      throw new Error(`Element not found: ${selector}`);
    }
    return element;
  }

  async function typeInto(selector: string, value: string): Promise<void> {
    const input = query<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    tournamentState = createFakeTournamentApiState();
    matchState = createFakePublicMatchState();
    liveState = createFakeLiveState();
    requests = installFakeFetch(
      createFakeLiveApi(
        liveState,
        tournamentState,
        createFakePublicMatchApi(matchState, tournamentState),
      ),
    );
    const fakeEventSources = createFakeEventSourceFactory();
    eventSources = fakeEventSources.instances;
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        { provide: EVENT_SOURCE_FACTORY, useValue: fakeEventSources.factory },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  return {
    get tournamentState() {
      return tournamentState;
    },
    get matchState() {
      return matchState;
    },
    get liveState() {
      return liveState;
    },
    get requests() {
      return requests;
    },
    get eventSource() {
      const eventSource = eventSources.at(-1);
      if (eventSource === undefined) {
        throw new Error('No event source created');
      }
      return eventSource;
    },
    async render(url) {
      harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(url);
      await settle();
      return normalizeText(document.body.textContent);
    },
    settle,
    pageText: () => normalizeText(document.body.textContent),
    currentUrl: () => TestBed.inject(Router).url,
    query,
    queryAll,
    typeInto,
    async enterSet(setNumber, player1Points, player2Points) {
      await typeInto(`#set-${setNumber}-player1`, player1Points);
      await typeInto(`#set-${setNumber}-player2`, player2Points);
    },
    async clickButton(label) {
      const target = queryAll<HTMLElement>('button, a').find((candidate) =>
        normalizeText(candidate.textContent).includes(label),
      );
      if (target === undefined) {
        throw new Error(`Button not found: ${label}`);
      }
      target.click();
      await settle();
    },
    async submitForm() {
      query<HTMLFormElement>('form').requestSubmit();
      await settle();
    },
    async announceTableChange(tableNumber) {
      this.eventSource.dispatch('table-changed', JSON.stringify({ tableNumber }));
      await settle();
    },
    async announceMatchChange(matchId) {
      this.eventSource.dispatch('match-changed', JSON.stringify({ matchId }));
      await settle();
    },
    async announceBracketChange(bracketId) {
      this.eventSource.dispatch('bracket-changed', JSON.stringify({ bracketId }));
      await settle();
    },
  };
}

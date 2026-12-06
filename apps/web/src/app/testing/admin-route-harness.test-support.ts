import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, vi } from 'vitest';
import { appConfig } from '../app.config';
import { type FakeApiRequest, installFakeFetch } from '../core/api/fake-fetch.test-support';
import {
  FAKE_ACCESS_TOKEN,
  FAKE_TOURNAMENT_ID,
  type FakeTournamentApiState,
  createFakeTournamentApi,
  createFakeTournamentApiState,
} from '../core/api/fake-tournament-api.test-support';
import { RefereeSessionStore } from '../core/auth/referee-session.store';
import { EVENT_SOURCE_FACTORY } from '../core/realtime/event-source-factory.token';
import { createFakeEventSourceFactory } from '../core/realtime/fake-event-source.test-support';
import { ADMIN_STREAM_OPENER } from '../core/realtime/admin-stream-opener.token';
import {
  type FakeAdminStream,
  createFakeAdminStream,
} from '../core/realtime/fake-admin-stream.test-support';

export const ADMIN_URL = `/t/${FAKE_TOURNAMENT_ID}/admin`;
const SETTLE_PASSES = 6;

export interface AdminRouteHarness {
  readonly state: FakeTournamentApiState;
  readonly requests: FakeApiRequest[];
  readonly adminStream: FakeAdminStream;
  render(url: string): Promise<string>;
  settle(): Promise<void>;
  pageText(): string;
  currentUrl(): string;
  query<TElement extends HTMLElement>(selector: string): TElement;
  queryAll<TElement extends HTMLElement>(selector: string): TElement[];
  typeInto(selector: string, value: string): Promise<void>;
  selectOption(selector: string, value: string): Promise<void>;
  clickButton(label: string, scopeSelector?: string): Promise<void>;
  clickLabelled(ariaLabel: string): Promise<void>;
  chooseFile(selector: string, file: File): Promise<void>;
  pressKey(selector: string, key: string): Promise<void>;
  emit(selector: string, eventName: string, payload: unknown): Promise<void>;
}

/** Prépare une application complète sur une API simulée, avec une session de juge-arbitre ouverte. */
export function useAdminRouteHarness(): AdminRouteHarness {
  let harness: RouterTestingHarness;
  let state = createFakeTournamentApiState();
  let requests: FakeApiRequest[] = [];
  let adminStream = createFakeAdminStream();

  async function settle(): Promise<void> {
    for (let pass = 0; pass < SETTLE_PASSES; pass += 1) {
      TestBed.tick();
      await harness.fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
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

  function normalizeText(text: string | null): string {
    return (text ?? '').replace(/\s+/g, ' ').trim();
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    state = createFakeTournamentApiState();
    requests = installFakeFetch(createFakeTournamentApi(state));
    const fakeFactory = createFakeEventSourceFactory();
    adminStream = createFakeAdminStream();
    TestBed.configureTestingModule({
      providers: [
        ...appConfig.providers,
        { provide: EVENT_SOURCE_FACTORY, useValue: fakeFactory.factory },
        { provide: ADMIN_STREAM_OPENER, useValue: adminStream.opener },
      ],
    });
    TestBed.inject(RefereeSessionStore).start({
      tournamentId: FAKE_TOURNAMENT_ID,
      accessToken: FAKE_ACCESS_TOKEN,
      expiresAt: '2099-01-01T00:00:00.000Z',
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  return {
    get state() {
      return state;
    },
    get requests() {
      return requests;
    },
    get adminStream() {
      return adminStream;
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
    async typeInto(selector, value) {
      const input = query<HTMLInputElement>(selector);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await settle();
    },
    async selectOption(selector, value) {
      const select = query<HTMLSelectElement>(selector);
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await settle();
    },
    async clickButton(label, scopeSelector = 'body') {
      const candidates = [...query(scopeSelector).querySelectorAll<HTMLElement>('button, a')];
      const target =
        candidates.find((candidate) => normalizeText(candidate.textContent) === label) ??
        candidates.find((candidate) => normalizeText(candidate.textContent).includes(label));
      if (target === undefined) {
        throw new Error(`Button not found: ${label}`);
      }
      target.click();
      await settle();
    },
    async clickLabelled(ariaLabel) {
      query(`[aria-label="${ariaLabel}"]`).click();
      await settle();
    },
    async chooseFile(selector, file) {
      const input = query<HTMLInputElement>(selector);
      Object.defineProperty(input, 'files', {
        configurable: true,
        value: { length: 1, 0: file, item: () => file },
      });
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await settle();
    },
    async pressKey(selector, key) {
      query(selector).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await settle();
    },
    async emit(selector, eventName, payload) {
      const target = harness.fixture.debugElement.query(By.css(selector));
      target.triggerEventHandler(eventName, payload);
      await settle();
    },
  };
}

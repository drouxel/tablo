import { vi } from 'vitest';

const NO_CONTENT_STATUS = 204;

export interface FakeApiRequest {
  readonly method: string;
  readonly path: string;
  readonly authorization: string | null;
  readonly creationKey: string | null;
  readonly body: unknown;
}

export interface FakeApiResponse {
  readonly status: number;
  readonly body?: unknown;
}

export type FakeApiHandler = (request: FakeApiRequest) => FakeApiResponse;

const NETWORK_FAILURE_STATUS = 0;

function readBody(rawBody: unknown): unknown {
  return typeof rawBody === 'string' ? (JSON.parse(rawBody) as unknown) : null;
}

/** Remplace `fetch` par un serveur d'API simulé ; retourne les requêtes reçues. */
export function installFakeFetch(handler: FakeApiHandler): FakeApiRequest[] {
  const receivedRequests: FakeApiRequest[] = [];
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    const request: FakeApiRequest = {
      method: init.method ?? 'GET',
      path: url,
      authorization: headers.get('authorization'),
      creationKey: headers.get('x-creation-key'),
      body: readBody(init.body),
    };
    receivedRequests.push(request);
    const response = handler(request);
    if (response.status === NETWORK_FAILURE_STATUS) {
      return Promise.reject(new TypeError('Failed to fetch'));
    }
    return Promise.resolve(
      new Response(
        response.status === NO_CONTENT_STATUS ? null : JSON.stringify(response.body ?? null),
        {
          status: response.status,
          headers: { 'content-type': 'application/json' },
        },
      ),
    );
  });
  return receivedRequests;
}

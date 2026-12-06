import { InjectionToken } from '@angular/core';

export interface AdminStreamRequest {
  readonly url: string;
  readonly accessToken: string;
  readonly signal: AbortSignal;
}

export interface AdminStreamResponse {
  readonly status: number;
  readonly body: ReadableStream<Uint8Array> | null;
}

export type AdminStreamOpener = (request: AdminStreamRequest) => Promise<AdminStreamResponse>;

/** Ouvre le flux SSE d'administration par `fetch`, car `EventSource` ne sait pas envoyer d'en-tête d'autorisation. */
export const ADMIN_STREAM_OPENER = new InjectionToken<AdminStreamOpener>('ADMIN_STREAM_OPENER', {
  providedIn: 'root',
  factory: () => async (request) => {
    const response = await fetch(request.url, {
      headers: { Authorization: `Bearer ${request.accessToken}`, Accept: 'text/event-stream' },
      signal: request.signal,
    });
    return { status: response.status, body: response.body };
  },
});

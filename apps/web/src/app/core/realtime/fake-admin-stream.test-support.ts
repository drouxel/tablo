import type { AdminStreamOpener, AdminStreamRequest } from './admin-stream-opener.token';

export interface FakeAdminStreamConnection {
  readonly request: AdminStreamRequest;
  readonly isAborted: () => boolean;
  push(text: string): void;
  emit(eventType: string, data: unknown): void;
  end(): void;
}

export interface FakeAdminStream {
  readonly opener: AdminStreamOpener;
  readonly connections: FakeAdminStreamConnection[];
  /** Nombre d'ouvertures demandées, y compris celles qui ont échoué. */
  attemptCount: number;
  /** Réponse HTTP des prochaines ouvertures ; 200 par défaut. */
  nextStatus: number;
  /** Fait échouer les prochaines ouvertures comme une coupure réseau. */
  isOffline: boolean;
  /** Retire le corps des prochaines réponses. */
  isBodyMissing: boolean;
  lastConnection(): FakeAdminStreamConnection;
}

/** Simule le flux SSE d'administration : chaque ouverture crée une connexion pilotable par le test. */
export function createFakeAdminStream(): FakeAdminStream {
  const encoder = new TextEncoder();
  const connections: FakeAdminStreamConnection[] = [];
  const fakeStream: FakeAdminStream = {
    connections,
    attemptCount: 0,
    nextStatus: 200,
    isOffline: false,
    isBodyMissing: false,
    lastConnection() {
      const connection = connections.at(-1);
      if (connection === undefined) {
        throw new Error('No admin stream connection opened');
      }
      return connection;
    },
    opener: (request) => {
      fakeStream.attemptCount += 1;
      if (fakeStream.isOffline) {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      let controller: ReadableStreamDefaultController<Uint8Array> | null = null;
      let isAborted = false;
      const body = new ReadableStream<Uint8Array>({
        start(streamController) {
          controller = streamController;
        },
      });
      request.signal.addEventListener('abort', () => {
        isAborted = true;
        try {
          controller?.error(new DOMException('Aborted', 'AbortError'));
        } catch {
          return;
        }
      });
      const connection: FakeAdminStreamConnection = {
        request,
        isAborted: () => isAborted,
        push: (text) => controller?.enqueue(encoder.encode(text)),
        emit: (eventType, data) =>
          connection.push(`event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`),
        end: () => controller?.close(),
      };
      connections.push(connection);
      return Promise.resolve({
        status: fakeStream.nextStatus,
        body: fakeStream.isBodyMissing ? null : body,
      });
    },
  };
  return fakeStream;
}

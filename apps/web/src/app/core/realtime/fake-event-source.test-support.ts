import type { RealtimeEventSource } from './event-source-factory.token';

const CONNECTING_READY_STATE = 0;
const OPEN_READY_STATE = 1;
const CLOSED_READY_STATE = 2;

export class FakeEventSource implements RealtimeEventSource {
  readyState = CONNECTING_READY_STATE;
  isClosed = false;

  private readonly listenersByType = new Map<string, ((event: MessageEvent) => void)[]>();

  constructor(readonly url: string) {}

  addEventListener(type: string, listener: (event: MessageEvent) => void): void {
    this.listenersByType.set(type, [...(this.listenersByType.get(type) ?? []), listener]);
  }

  close(): void {
    this.isClosed = true;
    this.readyState = CLOSED_READY_STATE;
  }

  open(): void {
    this.readyState = OPEN_READY_STATE;
    this.dispatch('open');
  }

  heartbeat(sentAt: string): void {
    this.dispatch('heartbeat', JSON.stringify({ sentAt }));
  }

  dispatch(type: string, data?: string): void {
    if (this.isClosed) {
      return;
    }
    const event = new MessageEvent(type, data === undefined ? {} : { data });
    this.listenersByType.get(type)?.forEach((listener) => listener(event));
  }

  failAndKeepRetrying(): void {
    this.readyState = CONNECTING_READY_STATE;
    this.dispatch('error');
  }

  failAndGiveUp(): void {
    this.readyState = CLOSED_READY_STATE;
    this.dispatch('error');
  }
}

export function createFakeEventSourceFactory(): {
  readonly instances: FakeEventSource[];
  readonly factory: (url: string) => FakeEventSource;
} {
  const instances: FakeEventSource[] = [];
  const factory = (url: string): FakeEventSource => {
    const fakeEventSource = new FakeEventSource(url);
    instances.push(fakeEventSource);
    return fakeEventSource;
  };
  return { instances, factory };
}

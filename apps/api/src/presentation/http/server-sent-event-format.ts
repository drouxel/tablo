export interface ServerSentEvent {
  readonly id?: number;
  readonly type: string;
  readonly data: unknown;
}

/** Sérialise un événement au format `text/event-stream`, terminé par une ligne vide. */
export function formatServerSentEvent(event: ServerSentEvent): string {
  const idLine = event.id === undefined ? '' : `id: ${event.id}\n`;
  return `${idLine}event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`;
}

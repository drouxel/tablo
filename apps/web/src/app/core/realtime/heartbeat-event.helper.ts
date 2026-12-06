import { type HeartbeatEventData, heartbeatEventDataSchema } from '@tablo/contracts';

/** Retourne les données d'un événement heartbeat, ou null si le contenu est invalide. */
export function parseHeartbeatEventData(rawEventData: unknown): HeartbeatEventData | null {
  if (typeof rawEventData !== 'string') {
    return null;
  }
  try {
    const parsingResult = heartbeatEventDataSchema.safeParse(JSON.parse(rawEventData));
    return parsingResult.success ? parsingResult.data : null;
  } catch {
    return null;
  }
}

// Shared by the server loader (warming.ts) and the client lists: no server imports here.

/** A creator inside their 48 hour account warm up (app migration 214). */
export interface WarmingCreator {
  id: string;
  name: string;
  avatarUrl: string | null;
  /** When the 48 hours end (ISO). */
  endsAt: string;
}

/** "31h left", or "40m left" in the last hour. */
export function warmingLeft(endsAt: string, now = Date.now()): string {
  const mins = Math.max(1, Math.ceil((Date.parse(endsAt) - now) / 60000));
  return mins >= 60 ? `${Math.ceil(mins / 60)}h left` : `${mins}m left`;
}

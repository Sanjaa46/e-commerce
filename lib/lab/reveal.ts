import "server-only";
import { randomBytes } from "node:crypto";

/*
 * "Shown only once" (docs/03 §10): a newly made secret is parked here under a random
 * id that the redirect carries (never the secret itself); the /lab page that reads it
 * takes it out, so a reload shows only the masked value. One Node process serves the
 * site, so memory is enough; anything unread for five minutes is dropped.
 */
const TTL_MS = 5 * 60_000;
const parked = new Map<string, { value: string; at: number }>();

export function stashReveal(value: string): string {
  const now = Date.now();
  for (const [id, entry] of parked) if (now - entry.at > TTL_MS) parked.delete(id);
  const id = randomBytes(12).toString("base64url");
  parked.set(id, { value, at: now });
  return id;
}

export function takeReveal(id: string | undefined): string | null {
  if (!id) return null;
  const entry = parked.get(id);
  parked.delete(id);
  return entry && Date.now() - entry.at <= TTL_MS ? entry.value : null;
}

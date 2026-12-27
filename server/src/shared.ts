// When the network drops, every fan comes back at once and asks for the same things. One database answer is
// shared by all of them. It is thrown away as soon as something new is sent (see hub.ts), or after a second.
import { ballsSince, pool } from "./db/pool.js";

const answers = new Map<string, { at: number; value: Promise<any> }>();
export const forget = (...keys: string[]) => keys.forEach((k) => answers.delete(k));

export function shared<T>(key: string, load: () => Promise<T>, maxAge = 1000): Promise<T> {
  const hit = answers.get(key);
  if (hit && Date.now() - hit.at < maxAge) return hit.value;
  const entry = { at: Date.now(), value: load() };       // the promise is shared, so 1,000 fans wait for ONE query
  answers.set(key, entry);
  entry.value.catch(() => { if (answers.get(key) === entry) answers.delete(key); });     // never keep a failure
  return entry.value;
}

export const allMatches = () => shared("matches", async () => (await pool.query("SELECT * FROM matches")).rows);
// Check this before using an id from a request in a key, or strangers could fill the memory with made-up ids.
export const findMatch = async (id: string) => (await allMatches()).find((m) => m.id === id);

// Missed balls. Nearly every fan was away for less than 300 balls (12 minutes) and is served from memory.
const RECENT = 300;
export async function missedBalls(matchId: string, since: number) {
  const recent = await shared(`${matchId}:balls`, async () => {
    const { rows } = await pool.query("SELECT last_seq FROM matches WHERE id = $1", [matchId]);
    const from = Math.max(0, rows[0].last_seq - RECENT);
    return { from, balls: await ballsSince(matchId, from) };
  });
  return since >= recent.from ? recent.balls.filter((b) => b.seq > since) : ballsSince(matchId, since);
}

// Scores of real matches from CricketData.org. Shown only: predictions and chat stay on the demo match.
// The free plan allows 100 calls a day, so one answer is kept for 15 minutes and shared by all fans.
import { Router } from "express";

export type RealMatch = { id: string; name: string; status: string; venue: string; scores: string[] };

export function readMatches(body: any): RealMatch[] {
  return (Array.isArray(body?.data) ? body.data : []).slice(0, 15).map((m: any) => ({
    id: String(m.id), name: String(m.name ?? ""), status: String(m.status ?? ""), venue: String(m.venue ?? ""),
    scores: (Array.isArray(m.score) ? m.score : []).map((s: any) => `${s.inning}: ${s.r}/${s.w} (${s.o} ov)`),
  }));
}

const KEEP_MS = 15 * 60 * 1000;
let saved: { matches: RealMatch[]; updatedAt: string | null } = { matches: [], updatedAt: null };
let triedAt = 0;
let running: Promise<void> | null = null;

async function refresh(key: string) {
  triedAt = Date.now();                        // a failed call also waits, so the daily limit is safe
  const res = await fetch(`https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(key)}&offset=0`,
    { signal: AbortSignal.timeout(5000) });
  const body: any = await res.json();
  if (body.status !== "success") throw new Error(body.reason ?? "provider refused");
  saved = { matches: readMatches(body), updatedAt: new Date().toISOString() };
}

export const realMatches = Router();
realMatches.get("/", async (_req, res) => {
  const key = process.env.CRICKET_API_KEY;
  if (!key) { res.json({ configured: false, updatedAt: null, matches: [] }); return; }
  if (Date.now() - triedAt > KEEP_MS) {
    running ??= refresh(key).catch((err) => console.warn("real scores failed:", err.message)).finally(() => { running = null; });
  }
  await running;
  if (!saved.updatedAt) { res.status(503).json({ error: "Real scores are not available right now. Try again later." }); return; }
  res.json({ configured: true, ...saved });
});

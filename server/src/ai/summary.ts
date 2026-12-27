// Innings summary: the code picks 3 highlights from saved balls; the AI may only retell them.
import type { BallMessage } from "../engine/simulator.js";
import { TEAMS } from "../engine/data.js";
import { askAi } from "./llm.js";

export type Summary = { innings: number; title: string; text: string; highlights: string[] };

export function inningsFacts(balls: BallMessage[]) {
  const last = balls.at(-1)!;
  const runs = new Map<string, number>(), wickets = new Map<string, number>(), overs = new Map<number, number>();
  for (const b of balls) {
    runs.set(b.striker, (runs.get(b.striker) ?? 0) + b.batterRuns);
    wickets.set(b.bowler, (wickets.get(b.bowler) ?? 0) + (b.wicket && b.wicket !== "run out" ? 1 : 0));
    overs.set(b.over, (overs.get(b.over) ?? 0) + b.totalRuns);
  }
  const top = <K>(m: Map<K, number>) => [...m].sort((a, b) => b[1] - a[1])[0];
  const [batter, batterRuns] = top(runs), [bowler, taken] = top(wickets), [over, overRuns] = top(overs);
  return {
    title: `${last.battingTeam} ${last.score}/${last.wickets} in ${last.overs} overs`,
    highlights: [
      `Top scorer: ${batter}, ${batterRuns} runs`,
      taken ? `Best bowler: ${bowler}, ${taken} wicket${taken === 1 ? "" : "s"}` : "No bowler took a wicket",
      `Biggest over: over ${over}, ${overRuns} runs`,
    ],
  };
}

// Refuse a text that names a player who is not in the facts.
export function onlyKnownPlayers(text: string, facts: string) {
  const surname = (name: string) => name.split(" ").at(-1)!;
  return TEAMS.flatMap((t) => t.players.map((p) => surname(p.name)))
    .every((s) => !new RegExp(`\\b${s}\\b`, "i").test(text) || new RegExp(`\\b${s}\\b`, "i").test(facts));
}

// Refuse a text with any number that is not in the facts.
export function onlyKnownNumbers(text: string, facts: string) {
  const known = new Set(facts.match(/\d+/g) ?? []);
  return (text.match(/\d+/g) ?? []).every((n) => known.has(n));
}

export async function summarise(balls: BallMessage[]): Promise<Summary> {
  const facts = inningsFacts(balls);
  const source = JSON.stringify(facts);
  const reply = await askAi(
    "Write a 2 sentence cricket innings summary using only these facts. No other numbers, names or claims.", source);
  const text = reply && reply.length < 500 && onlyKnownNumbers(reply, source) && onlyKnownPlayers(reply, source) ? reply : `${facts.title}.`;
  return { innings: balls[0].innings, title: facts.title, text, highlights: facts.highlights };
}

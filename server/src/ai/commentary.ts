// One AI line per ball, sent AFTER the score. The ball never waits for it.
import { pool } from "../db/pool.js";
import { TEAMS } from "../engine/scoring.js";
import type { BallMessage } from "../engine/simulator.js";
import type { Hub } from "../ws/hub.js";
import { aiAvailable, askAi } from "./llm.js";

const GAP_MS = Number(process.env.AI_COMMENTARY_GAP_MS ?? 15000);   // protects the free daily limit
let lastCall = 0;

// Refuse a line that contains a number or a player that is not part of this ball.
export function isFaithful(line: string, ball: BallMessage): boolean {
  const allowed = new Set([ball.batterRuns, ball.totalRuns, ball.score, ball.wickets, ball.over, ball.ball].map(String));
  ball.overs.split(".").forEach((n) => allowed.add(n));
  if ((line.match(/\d+/g) ?? []).some((n) => !allowed.has(n))) return false;
  const present = [ball.striker, ball.nonStriker, ball.bowler, ball.playerOut];
  return !TEAMS.flatMap((t) => t.players).some((name) =>
    !present.includes(name) && line.toLowerCase().includes(name.split(" ").at(-1)!.toLowerCase()));
}

export async function addCommentary(ball: BallMessage, hub: Hub) {
  if (!aiAvailable || hub.viewers() === 0 || Date.now() - lastCall < GAP_MS) return;  // the plain line stays
  lastCall = Date.now();
  const facts = { bowler: ball.bowler, batter: ball.striker, result: ball.text, score: `${ball.score}/${ball.wickets}`, overs: ball.overs };
  const line = await askAi(
    "Write ONE short cricket commentary sentence using only the facts given. No other numbers, names or claims.",
    JSON.stringify(facts));
  if (!line || line.length > 200 || !isFaithful(line, ball)) return;
  await pool.query("UPDATE balls SET data = data || jsonb_build_object('commentary', $3::text) WHERE match_id = $1 AND seq = $2",
    [ball.matchId, ball.seq, line]);
  hub.broadcast(ball.matchId, { type: "commentary", ballSeq: ball.seq, text: line });
}

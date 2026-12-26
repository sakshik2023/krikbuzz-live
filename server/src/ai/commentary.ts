// ENGINE 7: AI commentary. An AI line for every ball. Balls are sent AFTER the score, then described a few at a time in one
// request, so the score never waits and the free AI limit is not used up by one call per ball.
import { pool } from "../db/pool.js";
import { TEAMS } from "../engine/data.js";
import type { BallMessage } from "../engine/simulator.js";
import type { Hub } from "../ws/hub.js";
import { aiAvailable, askAi } from "./llm.js";

const GAP_MS = Number(process.env.AI_COMMENTARY_GAP_MS) || 12000;

// Refuse a line that contains a number or a player that is not part of this ball.
export function isFaithful(line: string, ball: BallMessage): boolean {
  const allowed = new Set([ball.batterRuns, ball.totalRuns, ball.score, ball.wickets, ball.over, ball.ball].map(String));
  ball.overs.split(".").forEach((n) => allowed.add(n));
  if ((line.match(/\d+/g) ?? []).some((n) => !allowed.has(n))) return false;
  const present = [ball.striker, ball.nonStriker, ball.bowler, ball.playerOut]
    .filter((n): n is string => Boolean(n)).map((n) => n.toLowerCase());
  // Take out the names that ARE in this ball first, so "David Warner" is not mistaken for Tim David.
  const rest = present.reduce((text, name) => text.replaceAll(name, ""), line.toLowerCase());
  const shared = present.map((n) => n.split(" ").at(-1));               // e.g. two players called Yadav
  return !TEAMS.flatMap((t) => t.players.map((p) => p.name)).some((name) => {
    const surname = name.split(" ").at(-1)!.toLowerCase();
    return !present.includes(name.toLowerCase()) && !shared.includes(surname) && new RegExp(`\\b${surname}\\b`).test(rest);
  });
}

export function createCommentator(hub: Hub) {
  let waiting: BallMessage[] = [];

  async function flush() {
    const balls = waiting.splice(0, 8);
    if (!balls.length || hub.viewers() === 0) return;
    const facts = balls.map((b) => ({ bowler: b.bowler, batter: b.striker, result: b.text,
      score: `${b.score}/${b.wickets}`, overs: b.overs }));
    const reply = await askAi(
      "For each ball in the list write ONE short cricket commentary sentence using only that ball's facts. " +
      "Reply with only a JSON array of strings, same order and same length.", JSON.stringify(facts), 10000);
    if (!reply) return;
    const lines: unknown = JSON.parse(reply.slice(reply.indexOf("["), reply.lastIndexOf("]") + 1));
    if (!Array.isArray(lines) || lines.length !== balls.length) return;     // the plain lines stay
    for (const [i, ball] of balls.entries()) {
      const line = lines[i];
      if (typeof line !== "string" || line.length > 200 || !isFaithful(line, ball)) continue;
      await pool.query("UPDATE balls SET data = data || jsonb_build_object('commentary', $3::text) WHERE match_id = $1 AND seq = $2",
        [ball.matchId, ball.seq, line]);
      hub.broadcast(ball.matchId, { type: "commentary", ballSeq: ball.seq, text: line });
    }
  }

  if (aiAvailable) setInterval(() => flush().catch((err) => console.warn("commentary failed", err.message)), GAP_MS).unref();
  return (ball: BallMessage) => { if (aiAvailable) waiting = [...waiting, ball].slice(-16); };
}

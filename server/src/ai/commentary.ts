// ENGINE 7: AI commentary. Balls are described AFTER they are sent, a few in one request, so the score never waits
// and the free AI limit is not used up by one call per ball. Until then (or if the AI fails) the line from
// plainLine.ts is shown.
import { pool } from "../db/pool.js";
import { TEAMS } from "../engine/data.js";
import type { BallMessage } from "../engine/simulator.js";
import type { Hub } from "../ws/hub.js";
import { aiAvailable, askAi } from "./llm.js";

const GAP_MS = Number(process.env.AI_COMMENTARY_GAP_MS) || 12000;
// Chat moderation and "Ask" use the same free AI quota, so commentary may only use part of it.
const CALLS_PER_DAY = Number(process.env.AI_COMMENTARY_CALLS_PER_DAY) || 400;

const NUMBER_WORDS: Record<string, string> = { two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8",
  nine: "9", ten: "10" };

// A claim (words) is only allowed when the ball proves it.
const CLAIMS: [RegExp, (b: BallMessage) => boolean][] = [
  [/\b(six(es)?|maximum)\b/, (b) => b.batterRuns === 6],
  [/\bfours?\b/, (b) => b.batterRuns === 4],
  [/\bboundar(y|ies)\b/, (b) => b.batterRuns >= 4],
  [/\b(single)\b/, (b) => b.totalRuns === 1],
  [/\b(double|brace|couple)\b/, (b) => b.totalRuns === 2],
  [/\bdot\b/, (b) => b.totalRuns === 0],
  [/\bwides?\b/, (b) => b.extras.wides > 0],
  [/\bno[- ]ball\b/, (b) => b.extras.noballs > 0],
  [/\b(wicket|dismiss(ed|es|al)?|departs?|gone|is out|walks? back)\b/, (b) => Boolean(b.wicket)],
  [/\b(caught|catch(es)?)\b/, (b) => b.wicket === "caught" || b.wicket === "caught and bowled"],
  [/\b(bowled|stumps|timber)\b/, (b) => b.wicket === "bowled" || b.wicket === "caught and bowled"],
  [/\brun[- ]out\b/, (b) => b.wicket === "run out"],
  [/\blbw\b/, (b) => b.wicket === "lbw"],
  [/\bstump(ed|ing)\b/, (b) => b.wicket === "stumped"],
  // One ball can never prove these, so they are always refused.
  [/\b(fifty|half[- ]century|century|hundred|hat[- ]?trick|maiden|records?|duck|debut|career|milestone)\b/, () => false],
];

// Refuse a line with a number, a player or an event that is not part of this ball.
export function isFaithful(line: string, ball: BallMessage): boolean {
  const text = line.toLowerCase();
  if (CLAIMS.some(([words, proven]) => words.test(text) && !proven(ball))) return false;

  const allowed = new Set([ball.batterRuns, ball.totalRuns, ball.score, ball.wickets, ball.over, ball.ball].map(String));
  ball.overs.split(".").forEach((n) => allowed.add(n));
  if ((text.match(/\d+/g) ?? []).some((n) => !allowed.has(n))) return false;
  // A number in words, or "3 runs", speaks of this ball's runs. In over 4.3 a "three" would otherwise pass.
  const runs = [String(ball.batterRuns), String(ball.totalRuns)];
  const claimed = [...(text.match(/[a-z]+/g) ?? []).flatMap((w) => NUMBER_WORDS[w] ?? []), ...[...text.matchAll(/(\d+) runs?\b/g)].map((m) => m[1])];
  if (claimed.some((n) => !runs.includes(n))) return false;

  const present = [ball.striker, ball.nonStriker, ball.bowler, ball.playerOut]
    .filter((n): n is string => Boolean(n)).map((n) => n.toLowerCase());
  // Take out the names that ARE in this ball first, so "David Warner" is not mistaken for Tim David.
  const rest = present.reduce((t, name) => t.replaceAll(name, ""), text);
  const shared = present.map((n) => n.split(" ").at(-1));               // e.g. two players called Yadav
  return !TEAMS.flatMap((t) => t.players.map((p) => p.name)).some((name) => {
    const surname = name.split(" ").at(-1)!.toLowerCase();
    return !present.includes(name.toLowerCase()) && !shared.includes(surname) && new RegExp(`\\b${surname}\\b`).test(rest);
  });
}

// The AI's reply as one entry per ball: a checked line, or null where the line cannot be used.
export function readLines(reply: string | null, balls: BallMessage[]): (string | null)[] {
  let lines: unknown = null;
  try { lines = JSON.parse(reply!.slice(reply!.indexOf("["), reply!.lastIndexOf("]") + 1)); } catch { /* not JSON */ }
  if (!Array.isArray(lines) || lines.length !== balls.length) return balls.map(() => null);
  return balls.map((ball, i) => {
    const line = lines[i];
    return typeof line === "string" && line.length > 0 && line.length <= 200 && isFaithful(line, ball) ? line : null;
  });
}

// Which of the last 20 balls still have only the line written by code? The database knows, so a restart loses nothing.
export async function withoutAiLine(matchId: string): Promise<BallMessage[]> {
  const { rows } = await pool.query(
    `SELECT b.seq, b.data FROM balls b JOIN matches m ON m.id = b.match_id
     WHERE b.match_id = $1 AND b.seq > m.last_seq - 20 AND b.data->>'commentaryBy' = 'code' ORDER BY b.seq`, [matchId]);
  return rows.map((r) => ({ type: "ball" as const, matchId, seq: r.seq, ...r.data }));
}

export function createCommentator(hub: Hub) {
  type Job = { ball: BallMessage; retried: boolean };
  let waiting: Job[] = [];
  let day = "", calls = 0;

  function withinBudget() {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== day) { day = today; calls = 0; }
    return ++calls <= CALLS_PER_DAY;
  }

  async function flush() {
    const jobs = waiting.splice(0, 10);
    if (!jobs.length || hub.viewers() === 0 || !withinBudget()) return;
    const balls = jobs.map((j) => j.ball);
    const facts = balls.map((b) => ({ bowler: b.bowler, batter: b.striker, result: b.text,
      score: `${b.score}/${b.wickets}`, overs: b.overs }));
    const reply = await askAi(
      "You are a lively cricket commentator. For each ball in the list write ONE short sentence using only that ball's facts. " +
      "Do not add milestones, fielders, shot distances or anything else that is not in the facts. " +
      "Reply with only a JSON array of strings, same order and same length.", JSON.stringify(facts), 10000, 1200);
    const lines = readLines(reply, balls);
    for (const [i, line] of lines.entries()) {
      const { ball, retried } = jobs[i];
      if (!line) { if (!retried) waiting.unshift({ ball, retried: true }); continue; }     // one more try, then the plain line stays
      await pool.query(
        `UPDATE balls SET data = data || jsonb_build_object('commentary', $3::text, 'commentaryBy', 'ai')
         WHERE match_id = $1 AND seq = $2`, [ball.matchId, ball.seq, line]);
      hub.broadcast(ball.matchId, { type: "commentary", ballSeq: ball.seq, text: line });
    }
  }

  if (aiAvailable) setInterval(() => flush().catch((err) => console.warn("commentary failed", err.message)), GAP_MS).unref();
  const add = (balls: BallMessage[]) => {
    const fresh = balls.filter((b) => !waiting.some((j) => j.ball.seq === b.seq)).map((ball) => ({ ball, retried: false }));
    waiting = [...waiting, ...fresh].sort((a, b) => a.ball.seq - b.ball.seq).slice(-20);
  };
  return {
    comment: (ball: BallMessage) => { if (aiAvailable) add([ball]); },
    // When this server starts bowling: continue where the last one stopped.
    resume: async (matchId = "demo") => { if (aiAvailable) add(await withoutAiLine(matchId)); },
  };
}

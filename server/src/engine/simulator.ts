// ENGINE 6: saving and live events. The loop: play a ball, save it, score predictions, then tell everyone.
import { existsSync, readFileSync } from "node:fs";
import type pg from "pg";
import { pool } from "../db/pool.js";
import { describe } from "../ai/plainLine.js";
import { BUCKETS, openTargets, overIsComplete, points } from "./predictions.js";
import type { Pitch } from "./data.js";
import { newInnings, type State } from "./matchState.js";
import { nextBallChances, type Odds } from "./probability.js";
import { playBall, type Ball } from "./rules.js";

const file = existsSync("odds.json") ? "odds.json" : "odds.sample.json";
const odds: Odds = JSON.parse(readFileSync(file, "utf8"));
console.log(`odds from ${file}`);

export const chancesFor = (state: State | null, pitch: Pitch) => nextBallChances(state, odds, pitch);

const TICK_MS = Number(process.env.TICK_MS) || 2500;

async function settlePredictions(client: pg.PoolClient, matchId: string, state: State, ball: Ball) {
  const innings = [matchId, state.cycle, state.innings];
  if (overIsComplete(ball)) {
    const { rows } = await client.query(
      `SELECT COALESCE(SUM((data->>'totalRuns')::int), 0)::int AS runs FROM balls
       WHERE match_id = $1 AND (data->>'cycle')::int = $2 AND (data->>'innings')::int = $3 AND (data->>'over')::int = $4`,
      [...innings, ball.over]);
    for (const bucket of BUCKETS) {
      await client.query(
        `UPDATE predictions SET points = $5, runs = $6 WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_no = $4
         AND bucket = $7 AND points IS NULL`, [...innings, ball.over, points(bucket, rows[0].runs), rows[0].runs, bucket]);
    }
  }
  // The innings ended: overs that were cut short or never bowled cannot be scored.
  if (state.inningsOver) await client.query(
    `UPDATE predictions SET cancelled = true WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND points IS NULL`, innings);
}

// The match loops forever, so without this the database would fill up. Old matches go; points stay in "predictions".
const KEEP_MATCHES = Number(process.env.KEEP_MATCHES) || 5;
const forgetOldBalls = (client: pg.PoolClient, matchId: string, cycle: number) => client.query(
  "DELETE FROM balls WHERE match_id = $1 AND (data->>'cycle')::int <= $2", [matchId, cycle - KEEP_MATCHES]);

export async function playOneBall(matchId: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // FOR UPDATE locks the row, so two balls can never get the same seq,
    // and nobody can submit a prediction while this ball is being saved.
    const { rows } = await client.query("SELECT last_seq, state, pitch FROM matches WHERE id = $1 FOR UPDATE", [matchId]);
    const seq: number = rows[0].last_seq + 1;
    const previous: State = rows[0].state ?? newInnings(1, 1, null);
    const pitch: Pitch = rows[0].pitch;
    const played = playBall(previous, odds, Math.random, pitch);
    const state = played.state;
    // Every ball gets a line at once, written by code. The AI may replace it a few seconds later.
    const ball = { ...played.ball, commentary: describe(played.ball, seq), commentaryBy: "code" as "code" | "ai" };
    await client.query("UPDATE matches SET last_seq = $2, state = $3 WHERE id = $1", [matchId, seq, state]);
    await client.query("INSERT INTO balls (match_id, seq, data) VALUES ($1, $2, $3)", [matchId, seq, ball]);
    await settlePredictions(client, matchId, state, ball);
    if (state.cycle !== previous.cycle) await forgetOldBalls(client, matchId, state.cycle);
    await client.query("COMMIT");
    return { type: "ball" as const, matchId, seq, ...ball, open: openTargets(state), next: chancesFor(state, pitch) };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
export type BallMessage = { type: "ball"; matchId: string; seq: number; commentary?: string; commentaryBy?: "code" | "ai" } & Ball;

export function createSimulator(publish: (ball: BallMessage) => void) {
  let queue: Promise<unknown> = Promise.resolve();
  // The timer and the admin button share one queue, so balls are sent in seq order.
  function bowl(matchId = "demo") {
    const result = queue.then(async () => {
      const ball = await playOneBall(matchId);
      publish(ball);                                      // only after COMMIT
      return ball;
    });
    queue = result.catch(() => {});
    return result;
  }
  let running = false;
  async function tick() {
    if (!running) return;
    const started = Date.now();
    await bowl().catch((err) => console.error("ball failed", err));   // one bad ball must not stop the match
    setTimeout(tick, Math.max(0, TICK_MS - (Date.now() - started)));
  }
  return { bowl,
    start: () => { running = true; void tick(); },
    stop: () => { running = false; return queue; } };     // resolves when the last ball is saved
}

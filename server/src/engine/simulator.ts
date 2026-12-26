// ENGINE 6: saving and live events. The loop: play a ball, save it, score predictions, then tell everyone.
import { existsSync, readFileSync } from "node:fs";
import type pg from "pg";
import { pool } from "../db/pool.js";
import { openTargets, points, type Bucket } from "./predictions.js";
import type { Pitch } from "./data.js";
import { newInnings, type State } from "./matchState.js";
import { nextBallChances, type Odds } from "./probability.js";
import { playBall, type Ball } from "./rules.js";

const file = existsSync("odds.json") ? "odds.json" : "odds.sample.json";
const odds: Odds = JSON.parse(readFileSync(file, "utf8"));
console.log(`odds from ${file}`);

export const chancesFor = (state: State | null, pitch: Pitch) => nextBallChances(state, odds, pitch);

const TICK_MS = Number(process.env.TICK_MS) || 2500;

async function settlePredictions(client: pg.PoolClient, matchId: string, state: State) {
  const where = [matchId, state.cycle, state.innings, state.lastOver];
  if (state.legalBalls % 6 === 0) {                       // the over is complete
    const { rows } = await client.query(
      `SELECT COALESCE(SUM((data->>'totalRuns')::int), 0)::int AS runs FROM balls
       WHERE match_id = $1 AND (data->>'cycle')::int = $2 AND (data->>'innings')::int = $3 AND (data->>'over')::int = $4`,
      where);
    for (const bucket of ["0-5", "6-10", "11+"] as Bucket[]) {
      await client.query(
        `UPDATE predictions SET points = $5 WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_no = $4
         AND bucket = $6`, [...where, points(bucket, rows[0].runs), bucket]);
    }
  }
  // An over cut short by the end of an innings is never scored: its points stay empty.
}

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
    const { state, ball } = playBall(previous, odds, Math.random, pitch);
    await client.query("UPDATE matches SET last_seq = $2, state = $3 WHERE id = $1", [matchId, seq, state]);
    await client.query("INSERT INTO balls (match_id, seq, data) VALUES ($1, $2, $3)", [matchId, seq, ball]);
    await settlePredictions(client, matchId, state);
    await client.query("COMMIT");
    return { type: "ball" as const, matchId, seq, ...ball, open: openTargets(state), next: chancesFor(state, pitch) };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
export type BallMessage = { type: "ball"; matchId: string; seq: number; commentary?: string } & Ball;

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
    stop: () => { running = false; } };
}

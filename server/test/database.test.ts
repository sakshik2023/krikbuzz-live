// Plays real balls through PostgreSQL in a match of its own. Run: DB_TEST=1 npm test   (needs npm run db)
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { withoutAiLine } from "../src/ai/commentary.js";
import { ballsSince, currentBalls, migrate, pool } from "../src/db/pool.js";
import { points } from "../src/engine/predictions.js";
import { playOneBall } from "../src/engine/simulator.js";
import { forget, missedBalls } from "../src/shared.js";

const skip = !process.env.DB_TEST;
const id = `test-${Date.now()}`;
let fan = 0;
before(async () => {
  if (skip) return;
  await migrate();
  await pool.query("INSERT INTO matches (id) VALUES ($1)", [id]);
  fan = (await pool.query("INSERT INTO users (email, name, password_hash) VALUES ($1, 'T', 'x') RETURNING id", [`${id}@example.com`])).rows[0].id;
});
after(async () => {
  if (!skip) {
    for (const t of ["predictions", "balls"]) await pool.query(`DELETE FROM ${t} WHERE match_id = $1`, [id]);
    await pool.query("DELETE FROM matches WHERE id = $1", [id]);
    await pool.query("DELETE FROM users WHERE id = $1", [fan]);
  }
  await pool.end();
});

test("two matches: every over is scored once, from all its balls, and never early", { skip }, async () => {
  for (const cycle of [1, 2]) for (const innings of [1, 2]) for (let over = 1; over <= 20; over++)
    await pool.query("INSERT INTO predictions (user_id, match_id, cycle, innings, over_no, bucket) VALUES ($1,$2,$3,$4,$5,'6-10')",
      [fan, id, cycle, innings, over]);

  const all: any[] = [];
  while ((all.at(-1)?.cycle ?? 1) <= 2) {
    const ball = await playOneBall(id);
    all.push(ball);
    if (!ball.isLegal && ball.ball === 1) {                // the case that used to be scored early
      const { rows } = await pool.query(
        "SELECT points FROM predictions WHERE match_id=$1 AND cycle=$2 AND innings=$3 AND over_no=$4", [id, ball.cycle, ball.innings, ball.over]);
      if (rows[0]) assert.equal(rows[0].points, null);
    }
  }
  assert.ok(all.every((b, i) => b.seq === i + 1 && b.commentary));

  const { rows } = await pool.query("SELECT * FROM predictions WHERE match_id = $1", [id]);
  for (const p of rows) {
    const over = all.filter((b) => b.cycle === p.cycle && b.innings === p.innings && b.over === p.over_no);
    const runs = over.reduce((n, b) => n + b.totalRuns, 0);
    if (over.some((b) => b.isLegal && b.ball === 6)) assert.deepEqual([p.points, p.runs, p.cancelled], [points("6-10", runs), runs, false]);
    else assert.deepEqual([p.points, p.cancelled], [null, true]);
  }
  const tail = await ballsSince(id, all.length - 5);       // replay: exactly the missed balls, in order
  assert.deepEqual(tail.map((b) => b.seq), all.slice(-5).map((b) => b.seq));
  assert.ok((await currentBalls(id)).every((b) => b.cycle === 3));
});

test("missed balls from memory are the same as from the database", { skip }, async () => {
  const last = (await ballsSince(id, 0)).at(-1)!.seq;
  assert.ok(last > 300);                                   // so both ways are used
  for (const since of [0, last - 301, last - 300, last - 299, last - 10, last - 1, last, last + 5])
    assert.deepEqual(await missedBalls(id, since), await ballsSince(id, since), `since ${since} of ${last}`);
  const ball = await playOneBall(id);
  forget(`${id}:balls`);                                   // hub.ts does this when it sends the ball
  assert.deepEqual((await missedBalls(id, last)).map((b) => b.seq), [ball.seq]);
});

test("after a restart, only recent balls without an AI line are described again", { skip }, async () => {
  const last = (await ballsSince(id, 0)).at(-1)!.seq;
  await pool.query(`UPDATE balls SET data = data || '{"commentaryBy":"ai"}' WHERE match_id = $1 AND seq = $2`, [id, last - 3]);
  const seqs = (await withoutAiLine(id)).map((b) => b.seq);
  assert.deepEqual(seqs, Array.from({ length: 20 }, (_, i) => last - 19 + i).filter((s) => s !== last - 3));
});

test("two balls at the same moment never share a number", { skip }, async () => {
  const seqs = (await Promise.all(Array.from({ length: 8 }, () => playOneBall(id)))).map((b) => b.seq);
  assert.equal(new Set(seqs).size, 8);
});

test("old matches are removed, the newest five stay", { skip }, async () => {
  await pool.query("UPDATE matches SET state = jsonb_set(jsonb_set(state, '{cycle}', '7'), '{inningsOver}', 'true') || '{\"innings\":2}' WHERE id = $1", [id]);
  await playOneBall(id);                                   // match 8 starts
  const { rows } = await pool.query("SELECT DISTINCT (data->>'cycle')::int AS c FROM balls WHERE match_id = $1", [id]);
  assert.deepEqual(rows.map((r) => r.c), [8]);             // 1, 2 and 3 were more than five matches ago
});

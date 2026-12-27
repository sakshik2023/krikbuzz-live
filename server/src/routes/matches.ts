import { Router } from "express";
import { z } from "zod";
import { ask } from "../ai/ask.js";
import { isAbusive } from "../ai/moderation.js";
import { summarise, type Summary } from "../ai/summary.js";
import { allow, DAY, MINUTE } from "../limits.js";
import { leaderboard } from "../leaderboard.js";
import { currentBalls, pool } from "../db/pool.js";
import { PITCHES } from "../engine/data.js";
import { BUCKETS, openTargets } from "../engine/predictions.js";
import { cardOf } from "../engine/scorecard.js";
import { chancesFor } from "../engine/simulator.js";
import { aiAvailable } from "../ai/llm.js";
import { allMatches, findMatch, forget, missedBalls, shared } from "../shared.js";
import { alertsEnabled } from "./push.js";
import { requireAdmin, requireUser, type User } from "./auth.js";
import type { Hub } from "../ws/hub.js";

const summaries = new Map<string, Promise<Summary>>();   // one AI call per finished innings

export function matchRoutes(hub: Hub, bowl: (matchId: string) => Promise<object>) {
  const r = Router();

  const summary = (m: any) => ({ id: m.id, name: "India vs Australia (demo)", status: "live",
    lastSeq: m.last_seq, state: m.state, open: openTargets(m.state), pitch: m.pitch, next: chancesFor(m.state, m.pitch) });

  r.get("/", async (_req, res) => {
    // "features" tells the website which optional parts are switched on, so it never shows a dead button.
    res.json({ matches: (await allMatches()).map(summary),
      features: { ai: aiAvailable, alerts: alertsEnabled, realScores: Boolean(process.env.CRICKET_API_KEY) } });
  });

  // Every route below needs a match that exists.
  r.param("id", async (_req, res, next, id) => {
    if (!(await findMatch(id))) { res.status(404).json({ error: "No such match" }); return; }
    next();
  });

  r.get("/:id/balls", async (req, res) => {
    const since = String(req.query.since ?? "0");
    if (!/^\d{1,9}$/.test(since)) { res.status(400).json({ error: "since must be a number" }); return; }
    res.json({ balls: await missedBalls(req.params.id, Number(since)) });
  });

  // The full scorecard of the current match. Browsers load it once and then add each live ball themselves.
  r.get("/:id/scorecard", async (req, res) => {
    const { id } = req.params;
    res.json({ scorecard: await shared(`${id}:scorecard`, async () => cardOf(await currentBalls(id))) });
  });

  r.post("/:id/predictions", requireUser, async (req, res) => {
    const body = z.object({ innings: z.number().int().min(1).max(2), over: z.number().int().min(1).max(20),
      bucket: z.enum(BUCKETS) }).parse(req.body);
    const user: User = res.locals.user;
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // FOR SHARE waits for any ball being saved, so a guess cannot sneak in after the over starts.
      const { rows } = await client.query("SELECT state FROM matches WHERE id = $1 FOR SHARE", [req.params.id]);
      const target = openTargets(rows[0].state).find((t) => t.innings === body.innings && t.over === body.over);
      if (!target) { await client.query("ROLLBACK"); res.status(409).json({ error: "That over is not open for guesses" }); return; }
      const done = await client.query(
        `INSERT INTO predictions (user_id, match_id, cycle, innings, over_no, bucket)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
        [user.id, req.params.id, target.cycle, body.innings, body.over, body.bucket]);
      await client.query("COMMIT");
      if (!done.rowCount) { res.status(409).json({ error: "You already guessed this over" }); return; }
      res.status(201).json({ prediction: body });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  });

  // The signed-in fan's own guesses, so it is clear where each point came from.
  r.get("/:id/predictions/mine", requireUser, async (req, res) => {
    const { rows } = await pool.query(
      `SELECT cycle, innings, over_no AS over, bucket, points, runs, cancelled
       FROM predictions WHERE match_id = $1 AND user_id = $2
       ORDER BY cycle DESC, innings DESC, over_no DESC LIMIT 5`, [req.params.id, res.locals.user.id]);
    res.json({ predictions: rows });
  });

  r.get("/:id/leaderboard", async (req, res) => {
    res.json({ leaderboard: await leaderboard(req.params.id) });
  });

  // Summary of the latest finished innings.
  r.get("/:id/summary", async (req, res) => {
    const id = req.params.id;
    const s = (await findMatch(id)).state;
    if (!s) { res.json({ summary: null }); return; }
    const done = s.inningsOver ? { cycle: s.cycle, innings: s.innings }
      : s.innings === 2 ? { cycle: s.cycle, innings: 1 } : { cycle: s.cycle - 1, innings: 2 };
    const key = `${id}:${done.cycle}:${done.innings}`;
    if (!summaries.has(key)) {
      const { rows } = await pool.query(
        `SELECT seq, data FROM balls WHERE match_id = $1 AND (data->>'cycle')::int = $2
         AND (data->>'innings')::int = $3 ORDER BY seq`, [id, done.cycle, done.innings]);
      if (!rows.length) { res.json({ summary: null }); return; }
      const made = summarise(rows.map((row) => ({ seq: row.seq, ...row.data })));
      made.catch(() => summaries.delete(key));
      summaries.set(key, made);
      if (summaries.size > 10) summaries.delete(summaries.keys().next().value!);
    }
    res.json({ summary: await summaries.get(key) });
  });

  r.get("/:id/chat", async (req, res) => {
    const { id } = req.params;
    res.json({ messages: await shared(`${id}:chat`, async () => (await pool.query(
      "SELECT id, name, text FROM chat_messages WHERE match_id = $1 ORDER BY id DESC LIMIT 50", [id])).rows.reverse()) });
  });

  r.post("/:id/chat", requireUser, async (req, res) => {
    const { text } = z.object({ text: z.string().trim().min(1).max(300) }).parse(req.body);
    const user: User = res.locals.user;
    if (!(await allow(`chat:${user.id}`, 5, 10_000))) { res.status(429).json({ error: "Slow down: 5 messages per 10 seconds" }); return; }
    if (await isAbusive(text)) { res.status(422).json({ error: "Message blocked by moderation" }); return; }
    const matchId = String(req.params.id);
    const { rows } = await pool.query(
      "INSERT INTO chat_messages (match_id, user_id, name, text) VALUES ($1, $2, $3, $4) RETURNING id, name, text",
      [matchId, user.id, user.name, text]);
    hub.broadcast(matchId, { type: "chat", ...rows[0] });
    res.status(201).json({ message: rows[0] });
  });

  r.post("/:id/ask", requireUser, async (req, res) => {
    const { question } = z.object({ question: z.string().trim().min(1).max(200) }).parse(req.body);
    const user: User = res.locals.user;
    if (!(await allow(`ask:${user.id}`, 30, MINUTE))) { res.status(429).json({ error: "Slow down: 30 questions per minute" }); return; }
    // 100 AI calls a day for one fan, 500 for the site: commentary and moderation use the same free plan.
    const mayUseAi = async () => await allow(`ask-ai:${user.id}`, 100, DAY) && await allow("ask-ai", 500, DAY);
    const match = await pool.query("SELECT state, pitch FROM matches WHERE id = $1", [req.params.id]);
    res.json(await ask(question, await currentBalls(String(req.params.id)),
      chancesFor(match.rows[0].state, match.rows[0].pitch), mayUseAi));
  });

  // The admin chooses the pitch; it changes the chances from the next ball.
  r.post("/:id/pitch", requireUser, requireAdmin, async (req, res) => {
    const { pitch } = z.object({ pitch: z.enum(PITCHES) }).parse(req.body);
    await pool.query("UPDATE matches SET pitch = $2 WHERE id = $1", [req.params.id, pitch]);
    forget("matches");
    res.json({ pitch });
  });

  r.post("/:id/simulate", requireUser, requireAdmin, async (req, res) => {
    res.json({ ball: await bowl(String(req.params.id)) });
  });

  return r;
}

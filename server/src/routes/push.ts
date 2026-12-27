// Wicket alerts using Web Push. Needs your own VAPID keys: npx web-push generate-vapid-keys
import { Router } from "express";
import { sendNotification, setVapidDetails } from "web-push";
import { z } from "zod";
import { pool } from "../db/pool.js";
import type { BallMessage } from "../engine/simulator.js";
import { requireUser } from "./auth.js";

const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = process.env;
export const alertsEnabled = Boolean(publicKey && privateKey);
if (alertsEnabled) setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", publicKey!, privateKey!);

// The server sends requests to this address, so only real browser push services are accepted.
export function isPushAddress(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.port && ["fcm.googleapis.com", "updates.push.services.mozilla.com",
      ".push.apple.com", ".notify.windows.com"].some((h) => h.startsWith(".") ? u.hostname.endsWith(h) : u.hostname === h);
  } catch { return false; }
}

export const push = Router();
push.get("/key", (_req, res) => { res.json({ key: alertsEnabled ? publicKey : null }); });
push.post("/subscribe", requireUser, async (req, res) => {
  const sub = z.object({ endpoint: z.string().max(1000).refine(isPushAddress),
    keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) }).parse(req.body);
  await pool.query(
    `INSERT INTO push_subscriptions (endpoint, user_id, data) VALUES ($1, $2, $3)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = $2, data = $3`, [sub.endpoint, res.locals.user.id, sub]);
  res.status(201).json({ ok: true });
});

let lastSent = 0;
export async function notifyWicket(ball: BallMessage) {
  if (!alertsEnabled || !ball.wicket || Date.now() - lastSent < 60000) return;     // at most one a minute
  lastSent = Date.now();
  const message = JSON.stringify({ title: "Wicket!", body: `${ball.playerOut} is out. ${ball.battingTeam} ${ball.score}/${ball.wickets}` });
  const { rows } = await pool.query("SELECT data FROM push_subscriptions");
  for (let i = 0; i < rows.length; i += 100) {
    await Promise.all(rows.slice(i, i + 100).map(({ data }) => sendNotification(data, message).catch(async (err) => {
      if (err.statusCode === 404 || err.statusCode === 410)      // the browser unsubscribed
        await pool.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [data.endpoint]);
    })));
  }
}

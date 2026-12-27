import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { Router, type RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { hasBlockedWord } from "../ai/moderation.js";
import { pool } from "../db/pool.js";
import { allow, MINUTE } from "../limits.js";

const SECRET = process.env.JWT_SECRET || randomBytes(32).toString("hex");
if (!process.env.JWT_SECRET) console.warn("JWT_SECRET not set: logins end when the server restarts");

export type User = { id: number; email: string; name: string; role: "fan" | "admin" };
const sign = (u: User) => ({ token: jwt.sign(u, SECRET, { expiresIn: "7d" }), user: u });
const email = z.string().trim().toLowerCase().email().max(200);

// Checked on the server, so hiding a button is never the only protection.
export const requireUser: RequestHandler = (req, res, next) => {
  try {
    res.locals.user = jwt.verify((req.headers.authorization ?? "").replace(/^Bearer /, ""), SECRET) as User;
    next();
  } catch {
    res.status(401).json({ error: "Please log in" });
  }
};
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (res.locals.user.role !== "admin") { res.status(403).json({ error: "Admins only" }); return; }
  next();
};

export const auth = Router();

// New passwords are hashed one at a time, so a crowd signing up does not hold up fans who are logging in.
let queue: Promise<unknown> = Promise.resolve();
function hashInTurn(password: string) {
  const hash = queue.then(() => bcrypt.hash(password, 10));
  queue = hash.catch(() => {});
  return hash;
}

auth.post("/signup", async (req, res) => {
  const body = z.object({ email, password: z.string().min(6).max(72), name: z.string().trim().min(1).max(40) })
    .parse(req.body);
  if (hasBlockedWord(body.name)) { res.status(422).json({ error: "Please choose another name" }); return; }   // shown on the leaderboard
  // Hashing a password is slow on purpose, so a flood of sign-ups could stop the site. The limit is for the whole site:
  // behind a hosting proxy a bot can fake its address. Logging in still works when it is reached.
  if (!(await allow("signup", 60, 5 * MINUTE))) { res.status(429).json({ error: "Many people are signing up. Try again in a few minutes" }); return; }
  const { rows } = await pool.query(
    `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING RETURNING id, email, name, role`,       // everyone who signs up is a fan
    [body.email, body.name, await hashInTurn(body.password)]);
  if (!rows[0]) { res.status(409).json({ error: "That email is already registered" }); return; }
  res.json(sign(rows[0]));
});

// Password guessing: after 10 wrong passwords for one email, wait 10 minutes. Kept in memory, per server.
const wrong = new Map<string, { count: number; until: number }>();

auth.post("/login", async (req, res) => {
  const body = z.object({ email, password: z.string().max(72) }).parse(req.body);
  const past = wrong.get(body.email);
  if (past && past.until < Date.now()) wrong.delete(body.email);
  else if (past && past.count >= 10) { res.status(429).json({ error: "Too many wrong passwords. Try again in 10 minutes" }); return; }
  const { rows } = await pool.query("SELECT * FROM users WHERE email = $1", [body.email]);
  if (!rows[0] || !(await bcrypt.compare(body.password, rows[0].password_hash))) {
    if (wrong.size > 10000) wrong.clear();                    // never grows without limit
    wrong.set(body.email, { count: (wrong.get(body.email)?.count ?? 0) + 1, until: Date.now() + 600000 });
    res.status(401).json({ error: "Wrong email or password" }); return;
  }
  wrong.delete(body.email);
  const { id, name, role } = rows[0];
  res.json(sign({ id, email: body.email, name, role }));
});

// These accounts come from server settings, never from the signup form. The fan one is for people trying the site.
export async function createAccounts() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, DEMO_FAN_EMAIL, DEMO_FAN_PASSWORD } = process.env;
  const save = async (mail: string | undefined, password: string | undefined, name: string, role: User["role"]) => {
    if (!mail || !password) return;
    await pool.query(
      `INSERT INTO users (email, name, password_hash, role) VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET password_hash = $3, role = $4`,
      [mail.toLowerCase(), name, await bcrypt.hash(password, 10), role]);
  };
  await save(DEMO_FAN_EMAIL, DEMO_FAN_PASSWORD, "Demo Fan", "fan");
  await save(ADMIN_EMAIL, ADMIN_PASSWORD, "Admin", "admin");       // last, so it wins if both emails are the same
}

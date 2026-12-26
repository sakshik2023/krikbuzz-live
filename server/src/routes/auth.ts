import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { Router, type RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { pool } from "../db/pool.js";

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

auth.post("/signup", async (req, res) => {
  const body = z.object({ email, password: z.string().min(6).max(72), name: z.string().trim().min(1).max(40) })
    .parse(req.body);
  const { rows } = await pool.query(
    `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING RETURNING id, email, name, role`,       // everyone who signs up is a fan
    [body.email, body.name, await bcrypt.hash(body.password, 10)]);
  if (!rows[0]) { res.status(409).json({ error: "That email is already registered" }); return; }
  res.json(sign(rows[0]));
});

auth.post("/login", async (req, res) => {
  const body = z.object({ email, password: z.string().max(72) }).parse(req.body);
  const { rows } = await pool.query("SELECT * FROM users WHERE email = $1", [body.email]);
  if (!rows[0] || !(await bcrypt.compare(body.password, rows[0].password_hash))) {
    res.status(401).json({ error: "Wrong email or password" }); return;
  }
  const { id, name, role } = rows[0];
  res.json(sign({ id, email: body.email, name, role }));
});

// The admin account comes from server settings, never from the signup form.
export async function createAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
  await pool.query(
    `INSERT INTO users (email, name, password_hash, role) VALUES ($1, 'Admin', $2, 'admin')
     ON CONFLICT (email) DO UPDATE SET password_hash = $2, role = 'admin'`,
    [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)]);
}

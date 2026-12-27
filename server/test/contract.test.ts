// Runs against a live server:  BASE_URL=http://localhost:3000 npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import WebSocket from "ws";

const base = process.env.BASE_URL;
const call = async (path: string, body?: object, token?: string) => {
  const res = await fetch(base + path, { method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: (await res.json()) as any };
};

test("the required API contract", { skip: !base }, async () => {
  assert.deepEqual((await call("/api/health")).body, { status: "ok" });
  const email = `t${Date.now()}@example.com`;
  const signup = await call("/api/auth/signup", { email, password: "secret1", name: "Tester" });
  assert.ok(signup.body.token && signup.body.user.role === "fan");
  const { token } = (await call("/api/auth/login", { email, password: "secret1" })).body;
  assert.ok((await call("/api/matches")).body.matches.some((m: any) => m.id === "demo"));

  await new Promise((r) => setTimeout(r, 3000));
  const { balls } = (await call("/api/matches/demo/balls?since=0")).body;
  assert.ok(balls.length > 0 && balls.every((b: any, i: number) => i === 0 || b.seq === balls[i - 1].seq + 1));

  const since = balls.at(-1).seq - 1;
  const got = await new Promise<any>((resolve) => {
    const ws = new WebSocket(`${base!.replace(/^http/, "ws")}/ws?matchId=demo&since=${since}`);
    ws.once("message", (m) => { resolve(JSON.parse(String(m))); ws.close(); });
  });
  assert.deepEqual([got.type, got.seq], ["ball", since + 1]);

  const match = (await call("/api/matches")).body.matches[0];
  const open = match.open.at(-1);                 // furthest open over
  const guess = { innings: open.innings, over: open.over, bucket: "6-10" };
  assert.equal((await call("/api/matches/demo/predictions", guess)).status, 401);
  assert.equal((await call("/api/matches/demo/predictions", guess, token)).status, 201);
  assert.equal((await call("/api/matches/demo/predictions", guess, token)).status, 409);
  assert.ok(Array.isArray((await call("/api/matches/demo/leaderboard")).body.leaderboard));

  assert.equal((await call("/api/matches/demo/chat", { text: "you idiot" }, token)).status, 422);
  // Normal sentences, because this test also runs on the live site, where fans can see them.
  for (const text of ["What a match!", "Great over", "Who wins this?", "Love this ground"])
    assert.equal((await call("/api/matches/demo/chat", { text }, token)).status, 201);
  assert.equal((await call("/api/matches/demo/chat", { text: "One more" }, token)).status, 429);

  assert.equal(typeof (await call("/api/matches/demo/ask", { question: "What is the score?" }, token)).body.answer, "string");
  assert.equal((await call("/api/matches/demo/simulate", {}, token)).status, 403);
  if (process.env.ADMIN_EMAIL) {
    const admin = (await call("/api/auth/login", { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })).body;
    assert.equal((await call("/api/matches/demo/simulate", {}, admin.token)).status, 200);
  }
});

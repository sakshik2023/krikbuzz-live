// The limits stop a flood, let normal use through, and end by themselves.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask } from "../src/ai/ask.js";
import { allow } from "../src/limits.js";

const many = async (key: string, tries: number, max: number, ms: number) =>
  (await Promise.all(Array.from({ length: tries }, () => allow(key, max, ms)))).filter(Boolean).length;

test("exactly the allowed number gets through, and one fan never uses up another's share", async () => {
  assert.equal(await many("chat:1", 50, 5, 10_000), 5);
  assert.equal(await allow("chat:2", 5, 10_000), true);
});

test("a limit ends by itself, even when the fan kept trying", async () => {
  assert.equal(await many("short", 3, 2, 60), 2);
  assert.equal(await allow("short", 2, 60), false);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(await allow("short", 2, 60), true);
});

test("Ask still answers when a fan has used up the AI", async () => {
  const ball = { seq: 1, innings: 1, battingTeam: "India", over: 1, ball: 1, overs: "0.1", striker: "Rohit Sharma", nonStriker: "Virat Kohli",
    bowler: "Pat Cummins", batterRuns: 4, totalRuns: 4, isLegal: true, wicket: null, score: 4, wickets: 0, runRate: 24, target: null,
    extras: { wides: 0, noballs: 0, byes: 0, legbyes: 0 } } as any;
  let asked = 0;
  const reply = await ask("What is the score?", [ball], {} as any, async () => { asked++; return false; });
  assert.match(reply.answer, /4/);
  assert.equal(asked, 1);
  await ask("What happens next ball?", [ball], { ball: "0.2", innings: 1, chances: [] } as any, async () => { asked++; return false; });
  assert.equal(asked, 1);                                  // no AI needed, so none of the share is used
});

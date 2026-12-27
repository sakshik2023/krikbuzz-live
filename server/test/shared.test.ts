// One answer for everybody, never an old one after something changed, and never a stored failure.
import assert from "node:assert/strict";
import { test } from "node:test";
import { forget, shared } from "../src/shared.js";

test("1,000 fans at once cause one question to the database", async () => {
  let asked = 0;
  const load = async () => ++asked;
  const all = await Promise.all(Array.from({ length: 1000 }, () => shared("a", load)));
  assert.equal(asked, 1);
  assert.ok(all.every((x) => x === 1));
  forget("a");                                             // a new ball was sent
  assert.equal(await shared("a", load), 2);
});

test("an answer that was still loading when a ball arrived is not given to later fans", async () => {
  let finish = (_: string) => {};
  const early = shared("b", () => new Promise<string>((r) => { finish = r; }));
  forget("b");
  const late = shared("b", async () => "with the new ball");
  finish("without it");
  assert.equal(await early, "without it");                 // hub.ts holds the new ball for this fan
  assert.equal(await late, "with the new ball");
  assert.equal(await shared("b", async () => "asked again"), "with the new ball");
});

test("a failure is not kept, and old answers expire", async () => {
  await assert.rejects(shared("c", async () => { throw new Error("database down"); }));
  assert.equal(await shared("c", async () => "back"), "back");
  await shared("d", async () => 1, 5);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(await shared("d", async () => 2, 5), 2);
});

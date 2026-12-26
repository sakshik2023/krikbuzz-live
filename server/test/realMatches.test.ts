import assert from "node:assert/strict";
import { test } from "node:test";
import { readMatches } from "../src/routes/realMatches.js";

test("real match reply is turned into simple score lines", () => {
  const [m] = readMatches({ data: [{ id: "a", name: "A v B", status: "Live", venue: "X", score: [{ inning: "A Inning 1", r: 50, w: 2, o: 6.3 }] }] });
  assert.deepEqual(m.scores, ["A Inning 1: 50/2 (6.3 ov)"]);
  assert.deepEqual(readMatches({ status: "failure" }), []);
});

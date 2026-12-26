import assert from "node:assert/strict";
import { test } from "node:test";
import { pickBall } from "../src/engine/ballOutcome.js";

test("common outcomes are picked more often", () => {
  const list = [{ name: "dot", count: 3 }, { name: "four", count: 1 }];
  let dots = 0;
  for (let i = 0; i < 10000; i++) if (pickBall(list).name === "dot") dots++;
  assert.ok(dots > 7200 && dots < 7800, `dots: ${dots}`);
});

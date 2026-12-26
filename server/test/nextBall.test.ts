import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { asksNextBall, nextBallAnswer } from "../src/ai/ask.js";
import { newInnings } from "../src/engine/matchState.js";
import { nextBallChances } from "../src/engine/probability.js";

const odds = JSON.parse(readFileSync("odds.sample.json", "utf8"));

test("next ball chances add up to about 100", () => {
  const n = nextBallChances(null, odds);
  const total = n.chances.reduce((sum, c) => sum + c.percent, 0);
  assert.ok(total >= 97 && total <= 103, `total ${total}`);
  assert.equal(n.ball, "0.1");
});

test("a free hit lowers the wicket chance", () => {
  const wicket = (freeHit: boolean) => nextBallChances({ ...newInnings(1, 1, null), freeHit }, odds)
    .chances.find((c) => c.label === "Wicket")!.percent;
  assert.ok(wicket(true) < wicket(false));
});

test("Ask gives chances for the next ball, never a sure answer", () => {
  assert.ok(asksNextBall("What happens next ball?"));
  assert.match(nextBallAnswer(nextBallChances(null, odds)).answer, /^Nobody knows for sure/);
});

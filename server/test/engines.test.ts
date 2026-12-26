import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { newInnings } from "../src/engine/matchState.js";
import { nextBallChances, pressure } from "../src/engine/probability.js";

const odds = JSON.parse(readFileSync("odds.sample.json", "utf8"));
const chance = (label: string, striker: number, pitch: "balanced" | "batting" | "bowling" = "balanced") =>
  nextBallChances({ ...newInnings(1, 1, null), striker }, odds, pitch).chances.find((c) => c.label === label)!.percent;

test("a stronger batter is out less often", () => {
  assert.ok(chance("Wicket", 2) < chance("Wicket", 10));          // Kohli, Arshdeep
});
test("a batting pitch gives more fours than a bowling pitch", () => {
  assert.ok(chance("Four", 0, "batting") > chance("Four", 0, "bowling"));
});
test("a hard chase adds pressure", () => {
  assert.equal(pressure(newInnings(1, 1, null)), 0);
  assert.ok(pressure({ ...newInnings(1, 2, 200), legalBalls: 90, runs: 100 }) > 0.9);
});

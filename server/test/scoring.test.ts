import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { newInnings } from "../src/engine/matchState.js";
import { playBall } from "../src/engine/rules.js";
import { type Odds, type Outcome } from "../src/engine/probability.js";

const ball = (x: Partial<Outcome>): Odds => {
  const list = [{ bat: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0, wicket: null, nonStrikerOut: false, count: 1, ...x }];
  return { powerplay: list, middle: list, death: list };
};
const start = newInnings(1, 1, null);

test("a single swaps the batters", () => {
  const { state } = playBall(start, ball({ bat: 1 }));
  assert.deepEqual([state.runs, state.legalBalls, state.striker], [1, 1, 1]);
});

test("a wide adds a run but not a ball", () => {
  const { state } = playBall(start, ball({ wides: 1 }));
  assert.deepEqual([state.runs, state.legalBalls, state.striker], [1, 0, 0]);
});

test("a no ball gives a free hit that a wide keeps", () => {
  let s = playBall(start, ball({ noballs: 1 })).state;
  s = playBall(s, ball({ wides: 1 })).state;
  assert.equal(s.freeHit, true);
});

test("the over ends once, even if a wide follows", () => {
  let s = start;
  for (let i = 0; i < 6; i++) s = playBall(s, ball({})).state;
  assert.equal(s.striker, 1);                       // swapped at the end of the over
  s = playBall(s, ball({ wides: 1 })).state;
  assert.equal(s.striker, 1);                       // not swapped again
});

test("ten wickets end the innings and the chase starts", () => {
  let s = start;
  for (let i = 0; i < 10; i++) s = playBall(s, ball({ wicket: "bowled" })).state;
  assert.equal(s.inningsOver, true);
  s = playBall(s, ball({})).state;
  assert.deepEqual([s.innings, s.target, s.wickets], [2, 1, 0]);
});

test("thousands of random balls never break a limit and the match loops", () => {
  const odds: Odds = JSON.parse(readFileSync("odds.sample.json", "utf8"));
  let s = start;
  for (let i = 0; i < 20000; i++) {
    s = playBall(s, odds).state;
    assert.ok(s.legalBalls <= 120 && s.wickets <= 10 && s.striker !== s.nonStriker);
    assert.ok(s.striker <= 10 && s.nonStriker <= 10);
  }
  assert.ok(s.cycle > 10);
});

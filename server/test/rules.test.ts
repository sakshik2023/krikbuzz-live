import assert from "node:assert/strict";
import { test } from "node:test";
import { answerQuestion, readQuestion } from "../src/ai/ask.js";
import { openTargets, points } from "../src/engine/predictions.js";
import { newInnings } from "../src/engine/matchState.js";

test("points: 10 for the right bucket, 3 for the next one", () => {
  assert.deepEqual([points("0-5", 5), points("6-10", 5), points("11+", 5), points("11+", 11)], [10, 3, 0, 10]);
});

test("only overs that have not started are open", () => {
  const s = { ...newInnings(1, 1, null), lastOver: 3 };
  assert.deepEqual(openTargets(s).map((t) => `${t.innings}:${t.over}`), ["1:4", "2:1"]);
});

const ball = (seq: number, x: object) => ({ type: "ball", matchId: "demo", seq, cycle: 1, innings: 1, over: 1, ball: seq,
  battingTeam: "India", striker: "Virat Kohli", nonStriker: "Rohit Sharma", bowler: "Pat Cummins", batterRuns: 4,
  extras: { wides: 0, noballs: 0, byes: 0, legbyes: 0 }, totalRuns: 4, isLegal: true, wicket: null, playerOut: null,
  score: seq * 4, wickets: 0, overs: `0.${seq}`, runRate: 24, target: null, text: "", ...x }) as any;
const balls = [ball(1, {}), ball(2, {})];
const reply = (q: string) => answerQuestion(readQuestion(q), balls);

test("answers are counted from the balls, with proof", () => {
  assert.match(reply("How many runs has Kohli scored?").answer, /8 runs from 2 balls/);
  assert.deepEqual(reply("What is the score?").proof, [2]);
});

test("refuses what the data cannot answer", () => {
  for (const q of ["How many runs did Dhoni score?", "Who will win?", "What is the weather?"])
    assert.match(reply(q).answer, /can't answer/, q);
});

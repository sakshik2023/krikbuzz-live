import assert from "node:assert/strict";
import { test } from "node:test";
import { isFaithful } from "../src/ai/commentary.js";
import { inningsFacts, onlyKnownNumbers } from "../src/ai/summary.js";
import { isPushAddress } from "../src/routes/push.js";

const ball = (over: number, striker: string, batterRuns: number, wicket: string | null = null) => ({
  over, striker, bowler: "Zampa", batterRuns, totalRuns: batterRuns, wicket,
  battingTeam: "India", score: 10, wickets: 1, overs: "2.0" }) as any;

test("innings summary has 3 highlights counted from the balls", () => {
  const facts = inningsFacts([ball(1, "Gill", 4), ball(1, "Gill", 0, "bowled"), ball(2, "Kohli", 6)]);
  assert.deepEqual(facts.highlights, ["Top scorer: Kohli, 6 runs", "Best bowler: Zampa, 1 wicket", "Biggest over: over 2, 6 runs"]);
});

test("a summary with a made-up number is refused", () => {
  assert.ok(onlyKnownNumbers("India made 10.", "India 10/1"));
  assert.ok(!onlyKnownNumbers("India made 99.", "India 10/1"));
});

test("only real push services are accepted", () => {
  assert.ok(isPushAddress("https://fcm.googleapis.com/fcm/send/abc"));
  assert.ok(!isPushAddress("http://fcm.googleapis.com/x"));
  assert.ok(!isPushAddress("https://localhost/x"));
  assert.ok(!isPushAddress("https://evil.example/fcm.googleapis.com"));
});

test("shared names are not mistaken for another player", () => {
  const b = { striker: "David Warner", nonStriker: "Travis Head", bowler: "Kuldeep Yadav", playerOut: null,
    batterRuns: 1, totalRuns: 1, score: 5, wickets: 0, over: 1, ball: 2, overs: "0.2", wicket: null,
    extras: { wides: 0, noballs: 0, byes: 0, legbyes: 0 } } as any;
  assert.ok(isFaithful("David Warner takes a single off Yadav.", b));
  assert.ok(!isFaithful("Kohli watches from the other end.", b));
});

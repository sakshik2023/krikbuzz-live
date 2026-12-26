// Plays thousands of innings in memory and prints what the simulator produces. Run: npm run check
import { existsSync, readFileSync } from "node:fs";
import { PITCHES, type Pitch } from "../src/engine/data.js";
import { newInnings, phaseOf } from "../src/engine/matchState.js";
import type { Odds } from "../src/engine/probability.js";
import { playBall } from "../src/engine/rules.js";

const odds: Odds = JSON.parse(readFileSync(existsSync("odds.json") ? "odds.json" : "odds.sample.json", "utf8"));

function measure(pitch: Pitch, times = 2000) {
  const total = { runs: 0, wickets: 0, balls: 0, fours: 0, sixes: 0 };
  const phase = { powerplay: [0, 0], middle: [0, 0], death: [0, 0] };       // runs, legal balls
  for (let i = 0; i < times; i++) {
    let state = newInnings(1, 1, null);
    while (!state.inningsOver) {
      const at = phaseOf(state.legalBalls);
      const next = playBall(state, odds, Math.random, pitch);
      state = next.state;
      phase[at][0] += next.ball.totalRuns;
      if (next.ball.isLegal) { phase[at][1]++; total.balls++; }
      if (next.ball.batterRuns === 4) total.fours++;
      if (next.ball.batterRuns === 6) total.sixes++;
    }
    total.runs += state.runs; total.wickets += state.wickets;
  }
  const rate = (p: number[]) => ((6 * p[0]) / p[1]).toFixed(1);
  console.log(`${pitch.padEnd(9)} score ${(total.runs / times).toFixed(0)}, wickets ${(total.wickets / times).toFixed(1)}, ` +
    `boundaries ${((100 * (total.fours + total.sixes)) / total.balls).toFixed(1)}%, run rate by stage ${rate(phase.powerplay)} / ${rate(phase.middle)} / ${rate(phase.death)}`);
}
console.log("Average first innings over 2000 tries. Compare with real T20 numbers.");
PITCHES.forEach((p) => measure(p));

// ENGINE 5: cricket rules. Old state + one outcome = new state and the ball to save.
// No database and no network here, so it is easy to test.
import { pickBall } from "./ballOutcome.js";
import { TEAMS, type Pitch } from "./data.js";
import type { State } from "./matchState.js";
import { bowlerFor, comingBall, type Odds } from "./probability.js";

export function playBall(previous: State, odds: Odds, random: () => number = Math.random, pitch: Pitch = "balanced") {
  const { s, over, list } = comingBall(previous, odds, pitch);   // engine 3
  const o = pickBall(list, random());                             // engine 4

  const batting = TEAMS[s.innings - 1].players.map((p) => p.name);
  const strikerName = batting[s.striker];
  const nonStrikerName = batting[s.nonStriker];
  const bowler = bowlerFor({ ...s, legalBalls: over * 6 }).name;   // five bowlers in turn, 4 overs each

  const total = o.bat + o.wides + o.noballs + o.byes + o.legbyes;
  const legal = o.wides === 0 && o.noballs === 0;
  const ballInOver = (s.legalBalls % 6) + 1;

  s.lastOver = over + 1;
  s.runs += total;
  if (legal) s.legalBalls += 1;
  if (o.noballs > 0) s.freeHit = true;
  else if (o.wides === 0) s.freeHit = false;          // a wide keeps the free hit

  // Batters swap ends after an odd number of runs that they actually ran.
  const ran = o.bat + o.byes + o.legbyes + Math.max(o.wides - 1, 0) + Math.max(o.noballs - 1, 0);
  if (ran % 2 === 1) [s.striker, s.nonStriker] = [s.nonStriker, s.striker];

  let playerOut: string | null = null;
  if (o.wicket) {
    playerOut = o.nonStrikerOut ? nonStrikerName : strikerName;
    s.wickets += 1;
    if (s.wickets < 10) {
      // The new batter takes the place of whoever was dismissed.
      if (batting[s.striker] === playerOut) s.striker = s.nextBatter;
      else s.nonStriker = s.nextBatter;
      s.nextBatter += 1;
    }
  }

  // End of over: swap ends again.
  if (legal && s.legalBalls % 6 === 0) [s.striker, s.nonStriker] = [s.nonStriker, s.striker];

  s.inningsOver = s.legalBalls === 120 || s.wickets === 10 || (s.target !== null && s.runs >= s.target);

  const overs = `${Math.floor(s.legalBalls / 6)}.${s.legalBalls % 6}`;
  const event = o.wicket ? `OUT! ${playerOut} (${o.wicket})`
    : o.wides ? `Wide, ${total}` : o.noballs ? `No ball, ${total}`
    : o.bat === 4 ? "FOUR" : o.bat === 6 ? "SIX" : `${total} run${total === 1 ? "" : "s"}`;

  const ball = {
    cycle: s.cycle, innings: s.innings, over: over + 1, ball: ballInOver,
    battingTeam: TEAMS[s.innings - 1].name,
    striker: strikerName, nonStriker: nonStrikerName, bowler,
    batterRuns: o.bat, extras: { wides: o.wides, noballs: o.noballs, byes: o.byes, legbyes: o.legbyes },
    totalRuns: total, isLegal: legal, wicket: o.wicket, playerOut,
    score: s.runs, wickets: s.wickets, overs,
    runRate: s.legalBalls ? Number(((s.runs * 6) / s.legalBalls).toFixed(2)) : 0,
    target: s.target,
    text: `${bowler} to ${strikerName}: ${event}`,
  };
  return { state: s, ball };
}
export type Ball = ReturnType<typeof playBall>["ball"];

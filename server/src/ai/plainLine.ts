// A commentary line written by code, from the ball only. It is there the moment the ball is sent, so no ball is ever
// without commentary: not when the AI is slow, out of quota, or its line was refused.
import type { Ball } from "../engine/rules.js";

export function describe(b: Ball, seq: number): string {
  const { striker, bowler } = b;
  const pick = (...lines: string[]) => lines[seq % lines.length];      // the same ball always gets the same line
  if (b.wicket === "run out") return pick(
    `Run out! ${b.playerOut} is short of the crease and has to go.`,
    `Mix-up in the middle, and ${b.playerOut} is run out.`);
  if (b.wicket === "bowled") return pick(
    `Bowled him! ${bowler} beats ${b.playerOut} and hits the stumps.`,
    `Timber! ${b.playerOut} is bowled by ${bowler}.`);
  if (b.wicket) return pick(
    `Gone! ${b.playerOut} is out ${b.wicket}, and ${bowler} has the wicket.`,
    `${bowler} strikes! ${b.playerOut} is out ${b.wicket}.`);
  if (b.extras.wides) return pick(
    `${bowler} strays too wide. ${b.battingTeam} get an extra.`,
    `Wide called against ${bowler}.`);
  if (b.extras.noballs) return pick(
    `${bowler} oversteps: no ball, and a free hit to come.`,
    `No ball from ${bowler}. ${b.battingTeam} have a free hit next.`);
  if (b.batterRuns === 6) return pick(
    `Six! ${striker} launches ${bowler} over the ropes.`,
    `${striker} sends that one all the way for six.`,
    `Huge hit from ${striker}: six off ${bowler}.`);
  if (b.batterRuns === 4) return pick(
    `Four! ${striker} finds the gap off ${bowler}.`,
    `${striker} beats the field and picks up four.`,
    `Cracking shot by ${striker}, four more to ${b.battingTeam}.`);
  if (b.extras.byes || b.extras.legbyes) return `Extras for ${b.battingTeam}: the ball gets away and they run.`;
  if (b.totalRuns === 0) return pick(
    `Dot ball. ${bowler} keeps ${striker} quiet.`,
    `${striker} defends, no run.`,
    `Tight from ${bowler}, and ${striker} cannot get it away.`,
    `${striker} looks for a gap but finds a fielder.`);
  if (b.totalRuns === 1) return pick(
    `${striker} nudges it away for a single.`,
    `Just the single for ${striker} off ${bowler}.`,
    `${striker} takes a quick single and rotates the strike.`);
  return pick(
    `Good running: ${striker} comes back for ${b.totalRuns}.`,
    `${striker} places it well and collects ${b.totalRuns}.`);
}

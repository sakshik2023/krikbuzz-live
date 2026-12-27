// The scorecard, counted ball by ball. The SAME file is used by the server (GET /scorecard, "Ask") and by
// the browser (which adds each live ball to it), so both always agree. That is why it imports nothing.
export type CardBall = {
  seq: number; cycle: number; innings: number; battingTeam: string; over: number; overs: string;
  striker: string; nonStriker: string; bowler: string; batterRuns: number; totalRuns: number; isLegal: boolean;
  extras: { wides: number; noballs: number; byes: number; legbyes: number };
  wicket: string | null; playerOut: string | null; score: number; wickets: number;
};
export type BatterLine = { name: string; runs: number; balls: number; fours: number; sixes: number; out: string | null };
export type BowlerLine = { name: string; balls: number; runs: number; wickets: number; dots: number };
export type Fall = { player: string; score: number; wicket: number; overs: string; seq: number };
export type InningsCard = {
  innings: number; team: string; score: number; wickets: number; overs: string;
  extras: { wides: number; noballs: number; byes: number; legbyes: number };
  batters: BatterLine[]; bowlers: BowlerLine[]; falls: Fall[]; overRuns: number[];
  partnership: { runs: number; balls: number };
};
export type Card = { cycle: number; lastSeq: number; innings: InningsCard[] };

export const emptyCard = (): Card => ({ cycle: 0, lastSeq: 0, innings: [] });
export const strikeRate = (b: BatterLine) => (b.balls ? ((100 * b.runs) / b.balls).toFixed(1) : "0.0");
export const economy = (b: BowlerLine) => (b.balls ? ((6 * b.runs) / b.balls).toFixed(2) : "0.00");
export const oversOf = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;

// Old card + one ball = new card. A ball that was already counted changes nothing.
export function addBall(old: Card, b: CardBall): Card {
  if (b.seq <= old.lastSeq) return old;
  const card: Card = b.cycle === old.cycle ? structuredClone(old) : { ...emptyCard(), cycle: b.cycle };   // a new match
  card.lastSeq = b.seq;

  let inn = card.innings.find((i) => i.innings === b.innings);
  if (!inn) {
    inn = { innings: b.innings, team: b.battingTeam, score: 0, wickets: 0, overs: "0.0", batters: [], bowlers: [], falls: [],
      overRuns: [], extras: { wides: 0, noballs: 0, byes: 0, legbyes: 0 }, partnership: { runs: 0, balls: 0 } };
    card.innings.push(inn);
  }
  const batter = (name: string) => {
    let line = inn.batters.find((x) => x.name === name);
    if (!line) inn.batters.push(line = { name, runs: 0, balls: 0, fours: 0, sixes: 0, out: null });
    return line;
  };
  const striker = batter(b.striker);
  batter(b.nonStriker);                                    // on the card even before facing a ball
  let bowler = inn.bowlers.find((x) => x.name === b.bowler);
  if (!bowler) inn.bowlers.push(bowler = { name: b.bowler, balls: 0, runs: 0, wickets: 0, dots: 0 });

  striker.runs += b.batterRuns;
  if (b.extras.wides === 0) striker.balls += 1;            // a wide is not a ball faced, a no ball is
  if (b.batterRuns === 4) striker.fours += 1;
  if (b.batterRuns === 6) striker.sixes += 1;

  const conceded = b.batterRuns + b.extras.wides + b.extras.noballs;    // byes are not the bowler's fault
  bowler.runs += conceded;
  if (b.isLegal) bowler.balls += 1;
  if (b.isLegal && conceded === 0) bowler.dots += 1;

  for (const k of ["wides", "noballs", "byes", "legbyes"] as const) inn.extras[k] += b.extras[k];
  inn.score = b.score; inn.wickets = b.wickets; inn.overs = b.overs;
  inn.overRuns[b.over - 1] = (inn.overRuns[b.over - 1] ?? 0) + b.totalRuns;
  inn.partnership.runs += b.totalRuns;
  if (b.isLegal) inn.partnership.balls += 1;

  if (b.wicket && b.playerOut) {
    const credited = b.wicket !== "run out";               // a run out is nobody's wicket
    if (credited) bowler.wickets += 1;
    batter(b.playerOut).out = credited ? `${b.wicket}, bowler ${b.bowler}` : b.wicket;
    inn.falls.push({ player: b.playerOut, score: b.score, wicket: b.wickets, overs: b.overs, seq: b.seq });
    inn.partnership = { runs: 0, balls: 0 };
  }
  return card;
}
export const cardOf = (balls: CardBall[]) => balls.reduce(addBall, emptyCard());

import { oversOf, type Card } from "../../../server/src/engine/scorecard";
import type { Ball } from "../api";

// What one ball looks like everywhere on the site: a short label and a colour.
export function chip(b: Ball): { label: string; kind: string; say: string } {
  if (b.wicket) return { label: "W", kind: "wicket", say: "wicket" };
  if (b.extras.wides) return { label: "Wd", kind: "extra", say: "wide" };
  if (b.extras.noballs) return { label: "Nb", kind: "extra", say: "no ball" };
  if (b.batterRuns === 6) return { label: "6", kind: "six", say: "six" };
  if (b.batterRuns === 4) return { label: "4", kind: "four", say: "four" };
  return { label: String(b.totalRuns), kind: b.totalRuns === 0 ? "dot" : "", say: `${b.totalRuns} run${s(b.totalRuns)}` };
}

const s = (n: number) => (n === 1 ? "" : "s");
export const short = (team: string) => team.slice(0, 3).toUpperCase();     // India -> IND

// Full name on a wide screen, "T. Head" on a phone.
const Name = ({ name }: { name: string }) => (
  <span><span className="long">{name}</span><span className="brief" aria-hidden="true">{name[0]}. {name.split(" ").slice(1).join(" ")}</span></span>
);

export function situation(b: Ball) {
  if (!b.target) return { text: b.wickets === 10 || b.overs === "20.0" ? `Innings over. The target is ${b.score + 1}` : `${b.battingTeam} are batting first`, rate: null };
  const need = b.target - b.score;
  const [overs, extra] = b.overs.split(".").map(Number);
  const left = 120 - (overs * 6 + extra);
  if (need <= 0) return { text: `${b.battingTeam} won by ${10 - b.wickets} wicket${s(10 - b.wickets)}`, rate: null };
  if (b.wickets === 10 || left === 0) return { text: need === 1 ? "Match tied" : `${b.battingTeam} lost by ${need - 1} run${s(need - 1)}`, rate: null };
  return { text: `${b.battingTeam} need ${need} from ${left} ball${s(left)}`, rate: ((need * 6) / left).toFixed(2) };
}

// Stays at the top of the screen once the big scoreboard has scrolled away.
export function MiniScore({ b }: { b: Ball }) {
  return (
    <span className="mini">
      <strong>{short(b.battingTeam)} {b.score}/{b.wickets}</strong>
      <span className="mini-more">{b.overs} ov{b.target ? `, need ${Math.max(b.target - b.score, 0)}` : ""}</span>
      <span key={b.seq} className={`chip small ${chip(b).kind}`}>{chip(b).label}</span>
    </span>
  );
}

export function Scoreboard({ balls, card, status }: { balls: Ball[]; card: Card | null; status: "loading" | "live" | "offline" }) {
  const b = balls[0];                                                     // newest ball
  if (!b) return <section className="hero" aria-label="Scoreboard"><p className="now">{status === "loading" ? "Loading the match…" : "Waiting for the first ball…"}</p></section>;

  const thisOver = balls.filter((x) => x.cycle === b.cycle && x.innings === b.innings && x.over === b.over).reverse();
  const current = card?.cycle === b.cycle ? card : null;
  const inn = current?.innings.find((i) => i.innings === b.innings);
  const first = b.innings === 2 ? current?.innings.find((i) => i.innings === 1) : undefined;
  const crease = inn?.batters.filter((x) => !x.out && [b.striker, b.nonStriker].includes(x.name)) ?? [];
  const bowler = inn?.bowlers.find((x) => x.name === b.bowler);
  const now = situation(b);
  const { kind } = chip(b);
  // Read aloud only for wickets and at the end of an over: one message every 2.5 seconds would be unbearable.
  const big = balls.find((x) => x.wicket || (x.isLegal && x.ball === 6));

  return (
    <section className="hero" aria-label="Scoreboard">
      <div>
        <p className="other">{first ? <><b>{first.team}</b> {first.score}/{first.wickets} <small>({first.overs})</small></> : "India v Australia, simulated T20"}</p>
        <div className="big">
          <p className="team">{b.battingTeam}</p>
          <p className="score">{b.score}<i>/</i>{b.wickets}</p>
          <p className="overs-now">{b.overs}<small> overs</small></p>
          {["four", "six", "wicket"].includes(kind) && <span key={b.seq} className={`moment ${kind}`} aria-hidden="true">{b.wicket ? "Out!" : kind === "six" ? "Six!" : "Four!"}</span>}
        </div>
        <p className="now">{now.text}</p>
        <dl className="facts">
          <div><dt>Run rate</dt><dd>{b.runRate.toFixed(2)}</dd></div>
          {now.rate && <div><dt>Needed</dt><dd>{now.rate}</dd></div>}
          {inn && <div><dt>Partnership</dt><dd>{inn.partnership.runs} <small>({inn.partnership.balls})</small></dd></div>}
        </dl>
      </div>
      <div>
        <ul className="crease" aria-label="Batting and bowling now">
          {crease.map((x) => <li key={x.name}><Name name={x.name} /><span><strong>{x.runs}</strong> <small>({x.balls})</small></span></li>)}
          {bowler && <li className="bowling"><Name name={bowler.name} /><span><strong>{bowler.wickets}/{bowler.runs}</strong> <small>({oversOf(bowler.balls)})</small></span></li>}
        </ul>
        <div className="this-over">
          <span>Over {b.over}</span>
          <ol aria-label={`Balls in over ${b.over}`}>
            {thisOver.map((x) => <li key={x.seq} className={`chip ${chip(x).kind}`} aria-label={chip(x).say}>{chip(x).label}</li>)}
          </ol>
        </div>
      </div>
      <p className="hidden" aria-live="polite">{big && (big.wicket ? `Wicket. ${big.playerOut} is out. ` : `End of over ${big.over}. `) + `${big.battingTeam} ${big.score} for ${big.wickets}.`}</p>
    </section>
  );
}

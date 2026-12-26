import type { Ball } from "../api";

// What one ball looks like on the scoreboard: a short label and a colour.
export function chip(b: Ball): { label: string; kind: string; say: string } {
  if (b.wicket) return { label: "W", kind: "wicket", say: "wicket" };
  if (b.extras.wides) return { label: "Wd", kind: "extra", say: "wide" };
  if (b.extras.noballs) return { label: "Nb", kind: "extra", say: "no ball" };
  if (b.batterRuns === 6) return { label: "6", kind: "six", say: "six" };
  if (b.batterRuns === 4) return { label: "4", kind: "four", say: "four" };
  return { label: String(b.totalRuns), kind: "", say: `${b.totalRuns} runs` };
}

function chase(b: Ball): string {
  if (!b.target) return "First innings";
  const need = b.target - b.score;
  const [overs, extra] = b.overs.split(".").map(Number);
  const left = 120 - (overs * 6 + extra);
  if (need <= 0) return `${b.battingTeam} won the match`;
  if (b.wickets === 10 || left === 0) return need === 1 ? "Match tied" : `${b.battingTeam} lost by ${need - 1} runs`;
  return `${b.battingTeam} need ${need} runs from ${left} balls`;
}

export function Scoreboard({ balls, status }: { balls: Ball[]; status: "loading" | "live" | "offline" }) {
  const b = balls[0];                                                     // newest ball
  const thisOver = b ? balls.filter((x) => x.cycle === b.cycle && x.innings === b.innings && x.over === b.over).reverse() : [];
  return (
    <section className="hero" aria-label="Scoreboard">
      <p className="hero-top">
        <span>India v Australia, practice match (simulated)</span>
        <span role="status" className={`pill ${status}`}>{status === "live" ? "Live" : status === "offline" ? "Reconnecting…" : "Connecting…"}</span>
      </p>
      {!b ? <p className="chase">{status === "loading" ? "Loading the match…" : "Waiting for the first ball…"}</p> : (
        <>
          <p className="team">{b.battingTeam}</p>
          <p className="score">{b.score}/{b.wickets} <small>{b.overs} overs</small></p>
          <p className="chase">{chase(b)}</p>
          <dl className="facts">
            <div><dt>Run rate</dt><dd>{b.runRate}</dd></div>
            {b.target && <div><dt>Target</dt><dd>{b.target}</dd></div>}
            <div><dt>Batting</dt><dd>{b.striker}*, {b.nonStriker}</dd></div>
            <div><dt>Bowling</dt><dd>{b.bowler}</dd></div>
          </dl>
          <ol className="over" aria-label={`Over ${b.over}`}>
            {thisOver.map((x) => <li key={x.seq} className={`chip ${chip(x).kind}`} aria-label={chip(x).say}>{chip(x).label}</li>)}
          </ol>
        </>
      )}
    </section>
  );
}

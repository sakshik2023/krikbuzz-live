import { useState } from "react";
import { economy, oversOf, strikeRate, type Card, type InningsCard } from "../../../server/src/engine/scorecard";

export function Scorecard({ card }: { card: Card | null }) {
  const [chosen, setChosen] = useState<number | null>(null);        // null = follow the innings being played
  if (!card || card.innings.length === 0) return <section><h2>Scorecard</h2><p>The scorecard appears after the first ball.</p></section>;
  const inn = card.innings.find((i) => i.innings === chosen) ?? card.innings.at(-1)!;
  return (
    <section aria-labelledby="card-title">
      <h2 id="card-title">Scorecard</h2>
      <div className="switch" role="group" aria-label="Choose innings">
        {card.innings.map((i) => (
          <button key={i.innings} aria-pressed={i === inn} onClick={() => setChosen(i.innings)}>
            {i.team} <strong>{i.score}/{i.wickets}</strong> <small>({i.overs})</small>
          </button>
        ))}
      </div>
      <InningsTable inn={inn} />
    </section>
  );
}

// "bowled, bowler Pat Cummins" -> "b Pat Cummins", the way scorecards write it.
const howOut = (out: string | null) => out ? out.replace(/^bowled, bowler /, "b ").replace(", bowler ", " b ") : "not out";

function InningsTable({ inn }: { inn: InningsCard }) {
  const { wides, noballs, byes, legbyes } = inn.extras;
  const most = Math.max(...inn.overRuns, 1);
  return (
    <>
      <table className="card">
        <thead><tr><th scope="col">Batter</th><th scope="col"><abbr title="Runs">R</abbr></th><th scope="col"><abbr title="Balls">B</abbr></th>
          <th scope="col"><abbr title="Fours">4s</abbr></th><th scope="col"><abbr title="Sixes">6s</abbr></th><th scope="col"><abbr title="Strike rate">SR</abbr></th></tr></thead>
        <tbody>{inn.batters.map((b) => (
          <tr key={b.name}><th scope="row">{b.name}<span className="quiet">{howOut(b.out)}</span></th>
            <td><strong>{b.runs}</strong></td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td><td>{strikeRate(b)}</td></tr>
        ))}</tbody>
      </table>
      <p className="line"><strong>Extras {wides + noballs + byes + legbyes}</strong> <span className="quiet">wides {wides}, no balls {noballs}, byes {byes}, leg byes {legbyes}</span></p>

      <table className="card">
        <thead><tr><th scope="col">Bowler</th><th scope="col"><abbr title="Overs">O</abbr></th><th scope="col"><abbr title="Runs">R</abbr></th>
          <th scope="col"><abbr title="Wickets">W</abbr></th><th scope="col"><abbr title="Dot balls">Dots</abbr></th><th scope="col"><abbr title="Economy">Econ</abbr></th></tr></thead>
        <tbody>{inn.bowlers.map((b) => (
          <tr key={b.name}><th scope="row">{b.name}</th><td>{oversOf(b.balls)}</td><td>{b.runs}</td><td><strong>{b.wickets}</strong></td><td>{b.dots}</td><td>{economy(b)}</td></tr>
        ))}</tbody>
      </table>

      <h3>Runs in each over</h3>
      <ol className="overs" aria-label="Runs in each over">
        {inn.overRuns.map((runs, i) => (
          <li key={i} aria-label={`Over ${i + 1}: ${runs} runs`}>
            <span className="tall" style={{ height: `${Math.round((56 * runs) / most) + 2}px` }} /><span>{runs}</span>
          </li>
        ))}
      </ol>

      {inn.falls.length > 0 && <>
        <h3>Fall of wickets</h3>
        <p className="line">{inn.falls.map((f) => `${f.score}/${f.wicket} (${f.player}, ${f.overs})`).join(", ")}</p>
      </>}
    </>
  );
}

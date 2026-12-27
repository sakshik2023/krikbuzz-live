import { useState } from "react";
import type { Ball } from "../api";
import { chip } from "./Scoreboard";

const isKey = (b: Ball) => Boolean(b.wicket) || b.batterRuns >= 4;

// balls = newest first. They are shown over by over, two overs at first.
export function Feed({ balls }: { balls: Ball[] }) {
  const [onlyKey, setOnlyKey] = useState(false);
  const [shown, setShown] = useState(2);
  if (balls.length === 0) return <p>No balls yet. The first one is on its way.</p>;

  const overs: Ball[][] = [];
  for (const b of balls) {
    const last = overs.at(-1)?.[0];
    if (last && last.cycle === b.cycle && last.innings === b.innings && last.over === b.over) overs.at(-1)!.push(b);
    else overs.push([b]);
  }
  const list = onlyKey ? overs.map((o) => o.filter(isKey)).filter((o) => o.length) : overs.slice(0, shown);

  return (
    <>
      <div className="switch slim" role="group" aria-label="Filter balls">
        <button aria-pressed={!onlyKey} onClick={() => setOnlyKey(false)}>Every ball</button>
        <button aria-pressed={onlyKey} onClick={() => setOnlyKey(true)}>Key moments</button>
      </div>
      {list.length === 0 && <p>No wicket, four or six in the last few overs.</p>}
      {list.map((over) => {
        const all = overs.find((o) => o.some((b) => b.seq === over[0].seq))!, end = all[0];
        const done = end.isLegal && end.ball === 6, runs = all.reduce((n, b) => n + b.totalRuns, 0);
        return (
          <div key={`${end.cycle}-${end.innings}-${end.over}`} className="over-block">
            <h3><span>Over {end.over}</span>
              {/* The oldest over on screen can be missing its first balls, so its total is left out. */}
              {all !== overs.at(-1) && <span>{runs} run{runs === 1 ? "" : "s"}{done ? "" : " so far"}</span>}
              <span>{end.battingTeam} {end.score}/{end.wickets}</span></h3>
            <ul>
              {over.map((b) => (
                <li key={b.seq} className={`ball-row ${isKey(b) ? `key ${chip(b).kind}` : ""}`}>
                  <span className={`chip ${chip(b).kind}`} aria-label={chip(b).say}>{chip(b).label}</span>
                  <div>
                    <p>{b.commentary ?? b.text}{b.commentaryBy === "ai" && <span className="tag" title="Written by AI from this ball's data, and checked">AI</span>}</p>
                    <p className="quiet">{b.over - 1}.{b.ball} {b.bowler} to {b.striker}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {!onlyKey && shown < overs.length && <button className="plain wide" onClick={() => setShown(shown + 3)}>Show older overs</button>}
    </>
  );
}

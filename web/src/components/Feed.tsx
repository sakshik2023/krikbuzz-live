import type { Ball } from "../api";
import { chip } from "./Scoreboard";

export function Feed({ balls }: { balls: Ball[] }) {
  if (balls.length === 0) return <p>No balls yet. The first one is on its way.</p>;
  return (
    <ul className="feed">
      {balls.map((b) => (
        <li key={b.seq}>
          {b.isLegal && b.ball === 6 && <p className="over-end">End of over {b.over}: {b.battingTeam} {b.score}/{b.wickets}</p>}
          <div className="ball-row">
            <span className="ball-no">{b.over - 1}.{b.ball}</span>
            <span className={`chip ${chip(b).kind}`} aria-hidden="true">{chip(b).label}</span>
            <div>
              <p>{b.text}</p>
              {b.commentary && <p className="quiet">{b.commentary}</p>}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

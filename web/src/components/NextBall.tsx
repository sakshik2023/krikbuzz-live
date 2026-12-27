import type { NextBallInfo } from "../api";

// Always in this order. Sorting by size made the bars jump around after every ball.
const ORDER: [label: string, short: string, kind: string][] = [["No run", "0", "dot"], ["1 run", "1", ""], ["2 or 3 runs", "2-3", ""],
  ["Four", "4", "four"], ["Six", "6", "six"], ["Wide or no ball", "Ex", "extra"], ["Wicket", "W", "wicket"]];

export function NextBall({ next }: { next: NextBallInfo | null }) {
  if (!next) return null;
  const percent = (label: string) => next.chances.find((c) => c.label === label)?.percent ?? 0;
  return (
    <section aria-labelledby="next-title">
      <h2 id="next-title">What could ball {next.ball} bring?{next.freeHit && <span className="tag">Free hit</span>}</h2>
      <ul className="chances">
        {ORDER.map(([label, text, kind]) => (
          <li key={label} aria-label={`${label}: ${percent(label)} percent`}>
            <span aria-hidden="true">{percent(label)}%</span>
            <span className="bar" style={{ height: `${percent(label) * 1.6 + 2}px` }} aria-hidden="true" />
            <span className={`chip small ${kind}`} title={label} aria-hidden="true">{text}</span>
          </li>
        ))}
      </ul>
      <p className="quiet">Worked out from the batter, the bowler, the pitch and the chase. These are chances, not a promise.</p>
    </section>
  );
}

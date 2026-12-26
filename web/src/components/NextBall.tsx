import type { NextBallInfo } from "../api";

export function NextBall({ next }: { next: NextBallInfo | null }) {
  if (!next) return null;
  return (
    <section aria-labelledby="next-title">
      <h2 id="next-title">Next ball prediction: {next.ball} (innings {next.innings}){next.freeHit ? ", free hit" : ""}</h2>
      <table className="chances">
        <tbody>{next.chances.map((c) => (
          <tr key={c.label}><th scope="row">{c.label}</th><td aria-hidden="true"><span className="bar" style={{ width: `${c.percent}%` }} /></td><td>{c.percent}%</td></tr>
        ))}</tbody>
      </table>
      <p className="quiet">These are chances, not a sure answer. The ball is picked at random using them.</p>
    </section>
  );
}

import { useEffect, useState } from "react";
import { api, type Session, type Target } from "../api";

type Mine = { cycle: number; innings: number; over: number; bucket: string; points: number | null; runs: number | null };

export function Predict({ open, session, refresh }: { open: Target[]; session: Session; refresh: string }) {
  const [message, setMessage] = useState("");
  const [mine, setMine] = useState<Mine[]>([]);
  const target = open[0];

  useEffect(() => {
    api<{ predictions: Mine[] }>("/api/matches/demo/predictions/mine", undefined, session.token)
      .then((d) => setMine(d.predictions)).catch(() => {});
  }, [refresh, message, session.token]);

  if (!target) return null;

  async function guess(bucket: string) {
    try {
      await api("/api/matches/demo/predictions", { ...target, bucket }, session.token);
      setMessage(`Locked in ${bucket} for over ${target.over} (innings ${target.innings}).`);
    } catch (err) { setMessage((err as Error).message); }
  }

  return (
    <section aria-labelledby="predict-title">
      <h2 id="predict-title">Guess over {target.over}, innings {target.innings}</h2>
      <p>How many runs will come? Right range: 10 points. One range away: 3. Closes when the over starts.</p>
      <div className="row">
        {["0-5", "6-10", "11+"].map((b) => <button key={b} onClick={() => guess(b)}>{b}</button>)}
      </div>
      <p role="status">{message}</p>
      {mine.length > 0 && <>
        <h3>Your guesses</h3>
        <ul>{mine.map((p) => (
          <li key={`${p.cycle}-${p.innings}-${p.over}`}>
            Over {p.over}, innings {p.innings}: you said {p.bucket}.{" "}
            {p.points === null ? "Not scored yet." : `${p.runs} runs came: +${p.points} points.`}
          </li>
        ))}</ul>
      </>}
    </section>
  );
}

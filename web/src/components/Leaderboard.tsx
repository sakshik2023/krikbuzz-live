import { useEffect, useState } from "react";
import { api } from "../api";

type Row = { rank: number; userId: number; name: string; points: number };

export function Leaderboard({ refresh, me }: { refresh: string; me?: number }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    // Wait a random moment, so thousands of screens do not all ask at the same instant.
    const timer = setTimeout(() => api<{ leaderboard: Row[] }>("/api/matches/demo/leaderboard")
      .then((d) => { setRows(d.leaderboard); setError(""); })
      .catch((e) => setError(e.message)), Math.random() * 1500);
    return () => clearTimeout(timer);
  }, [refresh]);

  return (
    <section aria-labelledby="board-title">
      <h2 id="board-title">Leaderboard</h2>
      {error ? <p role="alert" className="error">{error}</p>
        : !rows ? <p>Loading…</p>
        : rows.length === 0 ? <p>No guesses yet. Be the first.</p>
        : <table>
            <thead><tr><th scope="col">#</th><th scope="col">Fan</th><th scope="col">Points</th></tr></thead>
            <tbody>{rows.filter((r) => r.rank <= 10 || r.userId === me).map((r) => <tr key={r.userId} className={r.userId === me ? "me" : ""}><td>{r.rank}</td><td>{r.name}{r.userId === me && " (you)"}</td><td>{r.points}</td></tr>)}</tbody>
          </table>}
    </section>
  );
}

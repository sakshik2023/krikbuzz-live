import { useEffect, useState } from "react";
import { api } from "../api";

type Match = { id: string; name: string; status: string; venue: string; scores: string[] };
type Reply = { configured: boolean; updatedAt: string | null; matches: Match[] };

export function RealMatches({ active }: { active: boolean }) {
  const [data, setData] = useState<Reply | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!active) return;                                   // load only when the tab is opened
    api<Reply>("/api/real-matches").then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, [active]);

  if (error) return <p role="alert" className="error">{error}</p>;
  if (!data) return <p>Loading real matches…</p>;
  if (!data.configured) return <p>Real match scores are not switched on for this site yet.</p>;
  if (data.matches.length === 0) return <p>No real matches to show right now.</p>;
  return (
    <>
      <p className="quiet">From CricketData.org, last updated {new Date(data.updatedAt!).toLocaleTimeString()}. It can be several minutes behind.</p>
      <ul className="feed">
        {data.matches.map((m) => (
          <li key={m.id}>
            <p><strong>{m.name}</strong></p>
            {m.scores.map((s) => <p key={s} className="real-score">{s}</p>)}
            <p className="quiet">{m.status}. {m.venue}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

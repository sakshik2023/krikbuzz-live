import { useEffect, useState } from "react";
import { api } from "../api";

type Data = { title: string; text: string; highlights: string[] };

export function Summary({ refresh }: { refresh: string }) {
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => {
    api<{ summary: Data | null }>("/api/matches/demo/summary").then((d) => setData(d.summary)).catch(() => {});
  }, [refresh]);

  if (!data) return null;
  return (
    <section aria-labelledby="summary-title">
      <h2 id="summary-title">Last innings summary</h2>
      <p>{data.text}</p>
      <ul>{data.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
    </section>
  );
}

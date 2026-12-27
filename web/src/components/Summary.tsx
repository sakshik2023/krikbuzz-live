import { useEffect, useState } from "react";
import { api } from "../api";

type Data = { innings: number; title: string; text: string; highlights: string[] };

export function Summary({ refresh }: { refresh: string }) {
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => {
    api<{ summary: Data | null }>("/api/matches/demo/summary").then((d) => setData(d.summary)).catch(() => {});
  }, [refresh]);

  if (!data) return null;
  return (
    <section aria-labelledby="summary-title">
      <h2 id="summary-title">{data.title}</h2>
      {data.text !== `${data.title}.` && <p>{data.text}</p>}
      <dl className="highlights">
        {data.highlights.map((h) => {
          const [label, value] = h.split(": ");                   // "Top scorer: Rohit Sharma, 36 runs"
          return <div key={h}><dt>{value ? label : "Bowling"}</dt><dd>{value ?? label}</dd></div>;
        })}
      </dl>
    </section>
  );
}

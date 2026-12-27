// Both innings as two lines, over by over: who is ahead at this stage? Drawn from the scorecard, no chart library.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Card, InningsCard } from "../../../server/src/engine/scorecard";

const HEIGHT = 190, LEFT = 32, RIGHT = 12, TOP = 10, BOTTOM = 24;
const inOvers = (overs: string) => { const [o, b] = overs.split(".").map(Number); return o + b / 6; };   // "6.3" -> 6.5
const finished = (i: InningsCard) => Math.floor(inOvers(i.overs));
const after = (i: InningsCard, over: number) => i.overRuns.slice(0, over).reduce((a, b) => a + (b ?? 0), 0);

// The one sentence the chart is there to prove.
function headline([one, two]: InningsCard[]) {
  const n = two ? Math.min(finished(two), 20) : 0;
  if (!two || n === 0 || n > one.overRuns.length) return "How the innings is building";
  const gap = after(two, n) - after(one, n);
  const place = `after ${n} over${n === 1 ? "" : "s"}`;
  return gap === 0 ? `Level with ${one.team} ${place}` : `${two.team} are ${Math.abs(gap)} run${Math.abs(gap) === 1 ? "" : "s"} ${gap > 0 ? "ahead of" : "behind"} ${one.team} ${place}`;
}

export function RunChart({ card }: { card: Card | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [at, setAt] = useState<number | null>(null);              // the over being pointed at
  const ready = Boolean(card?.innings.length);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [ready]);
  if (!card || !ready) return null;

  const { innings } = card;
  const top = Math.max(100, Math.ceil(Math.max(...innings.map((i) => i.score)) / 50) * 50);
  const x = (over: number) => LEFT + (over / 20) * (width - LEFT - RIGHT);
  const y = (runs: number) => TOP + (1 - runs / top) * (HEIGHT - TOP - BOTTOM);
  const line = (i: InningsCard) => {
    const points = Array.from({ length: finished(i) + 1 }, (_, n) => [n, after(i, n)]);
    points.push([inOvers(i.overs), i.score]);                      // the over in progress
    return points.map(([o, r], n) => `${n ? "L" : "M"}${x(o).toFixed(1)} ${y(r).toFixed(1)}`).join("");
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const over = ((e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT) / (width - LEFT - RIGHT)) * 20;
    setAt(Math.min(20, Math.max(1, Math.round(over))));
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setAt((n) => Math.min(20, Math.max(1, (n ?? 0) + (e.key === "ArrowRight" ? 1 : -1))));
  };
  const value = (i: InningsCard, over: number) => (over <= finished(i) ? String(after(i, over)) : "not yet");

  return (
    <section aria-labelledby="race-title">
      <h2 id="race-title">{headline(innings)}</h2>
      <ul className="legend">
        {innings.map((i) => <li key={i.innings}><span className={`key-line t${i.innings}`} />{i.team} <strong>{i.score}/{i.wickets}</strong></li>)}
        <li><span className="key-dot" />Wicket</li>
      </ul>
      <div className="chart" ref={box}>
        <svg width={width} height={HEIGHT} role="img" tabIndex={0} aria-label={`Total runs after each over. ${headline(innings)}. Use the arrow keys to read each over.`}
          onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={keys}>
          {[0, top / 2, top].map((r) => <g key={r}><line className="grid" x1={LEFT} x2={width - RIGHT} y1={y(r)} y2={y(r)} /><text x={LEFT - 6} y={y(r) + 4} textAnchor="end">{r}</text></g>)}
          {[5, 10, 15, 20].map((o) => <text key={o} x={x(o)} y={HEIGHT - 6} textAnchor={o === 20 ? "end" : "middle"}>{o === 20 ? "20 overs" : o}</text>)}
          {at !== null && <line className="cross" x1={x(at)} x2={x(at)} y1={TOP} y2={HEIGHT - BOTTOM} />}
          {innings.map((i) => <path key={i.innings} className={`run-line t${i.innings}`} d={line(i)} />)}
          {innings.map((i) => i.falls.map((f) => <circle key={f.seq} className="fall" r="4" cx={x(inOvers(f.overs))} cy={y(f.score)} />))}
        </svg>
        {at !== null && (
          <div className="tip" role="status" style={{ left: Math.min(Math.max(x(at) - 60, 0), width - 120) }}>
            After over {at}
            {innings.map((i) => <span key={i.innings}><span className={`key-line t${i.innings}`} /><strong>{value(i, at)}</strong> {i.team}</span>)}
          </div>
        )}
      </div>
    </section>
  );
}

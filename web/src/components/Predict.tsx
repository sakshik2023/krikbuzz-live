import { useEffect, useState } from "react";
import { api, type Ball, type Session, type Target } from "../api";

type Mine = { cycle: number; innings: number; over: number; bucket: string; points: number | null; runs: number | null; cancelled: boolean };
const CHOICES = [["0-5", "Quiet"], ["6-10", "Steady"], ["11+", "Big over"]];

const result = (p: Mine) => p.cancelled ? "Not scored: the innings ended first"
  : p.points === null ? "Being bowled now" : `${p.runs} run${p.runs === 1 ? "" : "s"} came`;

// How long is left to guess? The over opens for guesses while the one before it is bowled.
function closing(target: Target, latest?: Ball) {
  if (!latest || latest.innings !== target.innings || latest.cycle !== target.cycle) return "Closes when the innings starts";
  const bowled = Number(latest.overs.split(".")[1]);
  return bowled === 0 && latest.over < target.over && latest.isLegal ? "Closes on the next ball" : `Closes in ${6 - bowled} ball${bowled === 5 ? "" : "s"}`;
}

export function Predict({ open, latest, session, refresh, onSignIn }: {
  open: Target[]; latest?: Ball; session: Session | null; refresh: string; onSignIn: () => void }) {
  const [error, setError] = useState("");
  const [mine, setMine] = useState<Mine[]>([]);
  const target = open[0];
  const token = session?.token;

  const load = async () => setMine(token ? (await api<{ predictions: Mine[] }>("/api/matches/demo/predictions/mine", undefined, token)).predictions : []);
  useEffect(() => { load().catch(() => {}); setError(""); }, [refresh, token]);

  if (!target) return null;
  const locked = mine.find((p) => p.cycle === target.cycle && p.innings === target.innings && p.over === target.over);
  const past = mine.filter((p) => p !== locked);

  async function guess(bucket: string) {
    if (!token) return onSignIn();
    setError("");
    try { await api("/api/matches/demo/predictions", { innings: target.innings, over: target.over, bucket }, token); }
    catch (err) { setError((err as Error).message); }
    await load().catch(() => {});
  }

  return (
    <section aria-labelledby="predict-title">
      <h2 id="predict-title">How many runs in over {target.over}?</h2>
      <p className="quiet"><strong className="closing">{closing(target, latest)}.</strong> Right range 10 points, one range away 3.</p>
      <div className="choices">
        {CHOICES.map(([bucket, name]) => (
          <button key={bucket} disabled={Boolean(locked)} aria-pressed={locked?.bucket === bucket} onClick={() => guess(bucket)}>
            <strong>{bucket}</strong><span>{name}</span>
          </button>
        ))}
      </div>
      <p role="status">{locked && `Locked in: ${locked.bucket}. Good luck!`}</p>
      {error && <p role="alert" className="error">{error}</p>}
      {past.length > 0 && <>
        <h3>Your last guesses</h3>
        <ul className="guesses">{past.map((p) => (
          <li key={`${p.cycle}-${p.innings}-${p.over}`}>
            <span>Over {p.over}: <strong>{p.bucket}</strong> <span className="quiet">{result(p)}</span></span>
            {p.points !== null && <span className={`points p${p.points}`}>+{p.points}</span>}
          </li>
        ))}</ul>
      </>}
    </section>
  );
}

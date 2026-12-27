// Keeps the ball feed and chat up to date, and recovers after a lost connection.
import { useEffect, useRef, useState } from "react";
import { addBall, type Card } from "../../server/src/engine/scorecard";
import { api, type Ball, type ChatMessage, type Features, type NextBallInfo, type Target } from "./api";

// The last balls and the scorecard are kept in the browser, so they still show without internet.
function stored<T>(key: string, empty: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? empty; } catch { return empty; }
}
function store(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

export function useLiveMatch(matchId: string) {
  const [balls, setBalls] = useState<Ball[]>(() => stored("balls", []));   // newest first
  const [card, setCard] = useState<Card | null>(() => stored("card", null));
  const [features, setFeatures] = useState<Features>({ ai: false, alerts: false, realScores: false });
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [open, setOpen] = useState<Target[]>([]);
  const [next, setNext] = useState<NextBallInfo | null>(null);
  const [status, setStatus] = useState<"loading" | "live" | "offline">("loading");
  const [missed, setMissed] = useState("");                   // "catch me up" text
  const last = useRef(balls[0]?.seq ?? 0);

  useEffect(() => store("balls", balls.slice(0, 30)), [balls]);
  useEffect(() => store("card", card), [card]);

  useEffect(() => {
    let ws: WebSocket | undefined;
    let timer = 0;
    let stopped = false;

    async function connect() {
      try {
        const { matches, features } = await api<{ features: Features;
          matches: { id: string; lastSeq: number; open: Target[]; next: NextBallInfo }[] }>("/api/matches");
        setFeatures(features);
        const match = matches.find((m) => m.id === matchId)!;
        setOpen(match.open);
        setNext(match.next);
        setChat((await api<{ messages: ChatMessage[] }>(`/api/matches/${matchId}/chat`)).messages);
        // The whole scorecard once; after this every live ball is added to it here.
        setCard((await api<{ scorecard: Card }>(`/api/matches/${matchId}/scorecard`)).scorecard);
        // Too far behind (or the database was reset): start again from the last 30 balls.
        if (last.current > match.lastSeq || match.lastSeq - last.current > 200) { last.current = 0; setBalls([]); }
        if (last.current === 0) last.current = Math.max(0, match.lastSeq - 30);   // first visit: last 30 balls
        else {
          const { balls: gap } = await api<{ balls: Ball[] }>(`/api/matches/${matchId}/balls?since=${last.current}`);
          if (gap.length > 1) setMissed(`While you were away: ${gap.length} balls, ` +
            `${gap.reduce((n, b) => n + b.totalRuns, 0)} runs, ${gap.filter((b) => b.wicket).length} wickets.`);
        }
      } catch {
        setStatus("offline");
        if (!stopped) timer = window.setTimeout(connect, 2000);
        return;
      }
      if (stopped) return;
      const scheme = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${scheme}://${location.host}/ws?matchId=${matchId}&since=${last.current}`);
      ws.onopen = () => setStatus("live");
      ws.onmessage = (event) => {
        const m = JSON.parse(event.data);
        if (m.type === "ball") {
          if (m.seq <= last.current) return;                   // duplicate
          if (m.seq > last.current + 1) { ws?.close(); return; }   // a ball is missing: reconnect and replay
          last.current = m.seq;
          if (m.open) setOpen(m.open);
          if (m.next) setNext(m.next);
          setBalls((list) => [m as Ball, ...list].slice(0, 60));
          setCard((c) => c && addBall(c, m as Ball));
        } else if (m.type === "commentary") {
          setBalls((list) => list.map((b) => (b.seq === m.ballSeq ? { ...b, commentary: m.text, commentaryBy: "ai" } : b)));
        } else if (m.type === "chat") {
          setChat((list) => (list.some((c) => c.id === m.id) ? list : [...list, m].slice(-50)));
        }
      };
      ws.onclose = () => {
        setStatus("offline");
        if (!stopped) timer = window.setTimeout(connect, 1000 + Math.random() * 2000);
      };
    }
    connect();
    return () => { stopped = true; clearTimeout(timer); ws?.close(); };
  }, [matchId]);

  return { balls, card, features, chat, open, next, status, missed, dismissMissed: () => setMissed("") };
}

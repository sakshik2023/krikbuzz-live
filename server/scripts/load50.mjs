// The brief's realtime test: 50 viewers, every ball to every viewer within 1 second, and a reconnect that misses nothing.
// Run: node scripts/load50.mjs wss://your-site.onrender.com      (or ws://localhost:3000)
import WebSocket from "ws";
const base = process.argv[2] ?? "ws://localhost:3000";
const VIEWERS = Number(process.argv[3]) || 50, SECONDS = 30;
const arrived = new Map();                       // seq -> when it reached each viewer
const open = (since, onBall) => {
  const ws = new WebSocket(`${base}/ws?matchId=demo${since === null ? "" : `&since=${since}`}`);
  ws.on("message", (text) => { const m = JSON.parse(text); if (m.type === "ball") onBall(m.seq, ws); });
  ws.on("error", (e) => console.error(e.message));
  return ws;
};
const sockets = Array.from({ length: VIEWERS }, () =>
  open(null, (seq) => arrived.set(seq, [...(arrived.get(seq) ?? []), Date.now()])));

// One more viewer loses the network after 3 balls, stays away for 8 seconds, then comes back with its last seq.
const seen = [];
let current = open(null, (seq, ws) => {
  if (seen.push(seq) < 3 || ws !== current) return;
  ws.terminate();
  setTimeout(() => { current = open(seen.at(-1), (s) => seen.push(s)); }, 8000);
});

setTimeout(() => {
  const full = [...arrived.entries()].sort((a, b) => a[0] - b[0]).slice(1, -1); // drop the edges
  const spread = Math.max(...full.map(([, t]) => Math.max(...t) - Math.min(...t)));
  const gap = Math.max(...full.slice(1).map(([, t], i) => t[0] - full[i][1][0]));
  const results = {
    "balls checked": full.length,
    "every viewer got every ball": full.length > 0 && full.every(([, t]) => t.length === VIEWERS),
    "slowest minus fastest viewer (ms)": spread,
    "longest gap between balls (ms)": gap,
    "reconnected viewer": `${seen.length} balls, in order with none missing: ${seen.every((s, i) => i === 0 || s === seen[i - 1] + 1)}`,
  };
  console.log(results);
  const ok = results["every viewer got every ball"] && spread < 1000 && gap <= 3000 && seen.length > 5 && results["reconnected viewer"].endsWith("true");
  console.log(ok ? "PASS" : "FAIL");
  process.exit(ok ? 0 : 1);
}, SECONDS * 1000);

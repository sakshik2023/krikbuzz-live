// 50 viewers at once. Run: node scripts/load50.mjs ws://localhost:3000
import WebSocket from "ws";
const base = process.argv[2] ?? "ws://localhost:3000";
const arrived = new Map();                       // seq -> times it reached each viewer
const sockets = Array.from({ length: 50 }, () => {
  const ws = new WebSocket(`${base}/ws?matchId=demo`);
  ws.on("message", (m) => {
    const { seq } = JSON.parse(m);
    arrived.set(seq, [...(arrived.get(seq) ?? []), Date.now()]);
  });
  ws.on("error", (e) => console.error(e.message));
  return ws;
});
setTimeout(() => {
  const full = [...arrived.entries()].sort((a, b) => a[0] - b[0]).slice(1, -1); // drop the edges
  const spread = full.map(([, t]) => Math.max(...t) - Math.min(...t));
  const gaps = full.slice(1).map(([, t], i) => t[0] - full[i][1][0]);
  console.log("balls checked:", full.length);
  console.log("every viewer got every ball:", full.every(([, t]) => t.length === 50));
  console.log("slowest minus fastest viewer (ms):", Math.max(...spread));
  console.log("longest gap between balls (ms):", Math.max(...gaps));
  sockets.forEach((s) => s.close());
}, 30000);

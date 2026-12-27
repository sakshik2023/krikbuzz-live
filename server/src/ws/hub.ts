// Live updates: ws://host/ws?matchId=demo&since=41
import type { Server } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { redis } from "../redis.js";
import { findMatch, forget, missedBalls } from "../shared.js";
import type { BallMessage } from "../engine/simulator.js";

// waiting = messages that arrive while we are still sending the missed balls
type Fan = { matchId: string; waiting: Array<{ seq?: number }> | null };

const MAX_BACKLOG = 1_000_000;   // bytes

export async function createHub(server: Server) {
  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 1024 });
  const fans = new Map<WebSocket, Fan>();

  wss.on("connection", async (socket, req) => {
    const params = new URL(req.url ?? "", "http://x").searchParams;
    const matchId = params.get("matchId") ?? "demo";
    const since = params.get("since");
    if (since !== null && !/^\d{1,9}$/.test(since)) return socket.close(1008, "bad since");

    // 1. Join first and hold new messages, so none can slip past.
    const fan: Fan = { matchId, waiting: [] };
    fans.set(socket, fan);
    socket.on("close", () => fans.delete(socket));
    socket.on("error", () => fans.delete(socket));

    try {
      if (!(await findMatch(matchId))) return socket.close(1008, "no such match");
      // 2. Send what was missed. (No "since" means no replay; since=0 means everything.)
      let last = 0;
      if (since !== null) {
        for (const ball of await missedBalls(matchId, Number(since))) {
          socket.send(JSON.stringify(ball));
          last = ball.seq;
        }
      }
      // 3. Send the held messages, skipping balls already sent, then go live.
      for (const m of fan.waiting!) if (m.seq === undefined || m.seq > last) socket.send(JSON.stringify(m));
      fan.waiting = null;
    } catch (err) {
      console.error("replay failed", err);
      socket.close(1011, "replay failed");      // the client reconnects and asks again
    }
  });

  // Close connections that stopped answering.
  const alive = new WeakSet<WebSocket>();
  wss.on("connection", (s) => { alive.add(s); s.on("pong", () => alive.add(s)); });
  setInterval(() => {
    for (const s of wss.clients) { if (!alive.has(s)) s.terminate(); else { alive.delete(s); s.ping(); } }
  }, 30000).unref();

  type Data = { seq?: number; [key: string]: unknown };

  // Something changed, so the shared answers about it are old.
  function outdate(id: string, data: Data) {
    if (data.type === "ball") forget("matches", `${id}:balls`, `${id}:scorecard`);
    if (data.type === "ball" && data.isLegal && data.ball === 6) forget(`${id}:leaderboard`);   // new points
    if (data.type === "commentary") forget(`${id}:balls`);
    if (data.type === "chat") forget(`${id}:chat`);
  }

  // Send to the fans connected to THIS server.
  function deliver(matchId: string, data: Data) {
    outdate(matchId, data);
    const message = JSON.stringify(data);
    for (const [socket, fan] of fans) {
      if (fan.matchId !== matchId) continue;
      if (fan.waiting) fan.waiting.push(data);
      // A phone that stopped reading must not fill the server's memory. It reconnects and gets a replay.
      else if (socket.bufferedAmount > MAX_BACKLOG) socket.terminate();
      else if (socket.readyState === WebSocket.OPEN) socket.send(message);
    }
  }
  // With Redis, every server hears every message, so fans on any server get it.
  if (redis) {
    const listener = redis.duplicate();
    listener.on("error", (err) => console.error("redis:", err.message));
    await listener.connect();
    await listener.subscribe("live", (text) => { const m = JSON.parse(text); deliver(m.matchId, m.data); });
  }
  function broadcast(matchId: string, data: Data) {
    if (!redis) return deliver(matchId, data);
    outdate(matchId, data);                                // here at once; the other servers when they hear it
    redis.publish("live", JSON.stringify({ matchId, data })).catch(() => deliver(matchId, data));
  }
  return {
    broadcast,
    publishBall: (ball: BallMessage) => broadcast(ball.matchId, ball),
    close: () => { for (const s of wss.clients) s.close(1001, "restarting"); },
    viewers: () => (redis ? Math.max(fans.size, 1) : fans.size),   // others may hold the fans
  };
}
export type Hub = Awaited<ReturnType<typeof createHub>>;

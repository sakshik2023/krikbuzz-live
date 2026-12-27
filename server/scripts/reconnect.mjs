// A reconnect rush: many fans lose the network together, miss 10 balls and come back at the same moment.
// Run: node scripts/reconnect.mjs [http://localhost:3000] [300]
// With the local database (npm run db) it also counts how many database transactions the rush caused.
import pg from "pg";
import WebSocket from "ws";
const base = process.argv[2] ?? "http://localhost:3000", FANS = Number(process.argv[3]) || 300, MISSED = 10;
const get = async (path) => { const r = await fetch(base + path); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const db = new pg.Client({ connectionString: "postgres://postgres:postgres@localhost:15432/postgres" });
const local = base.includes("localhost") && await db.connect().then(() => true, () => false);
const count = async () => {
  if (!local) return 0;
  await wait(11000);                                       // an idle connection publishes its counters up to 10 seconds late
  return Number((await db.query("SELECT xact_commit FROM pg_stat_database WHERE datname = 'postgres'")).rows[0].xact_commit);
};

// The same calls the website makes when it reconnects.
async function comeBack() {
  const started = Date.now();
  const { matches } = await get("/api/matches");
  await get("/api/matches/demo/chat");
  await get("/api/matches/demo/scorecard");
  const since = matches[0].lastSeq - MISSED;
  await get(`/api/matches/demo/balls?since=${since}`);
  const seqs = await new Promise((resolve, reject) => {
    const got = [], ws = new WebSocket(`${base.replace(/^http/, "ws")}/ws?matchId=demo&since=${since}`);
    ws.on("message", (t) => { const m = JSON.parse(t); if (m.type === "ball" && got.push(m.seq) === MISSED) { ws.close(); resolve(got); } });
    ws.on("error", reject);
  });
  return { ms: Date.now() - started, ok: seqs.every((s, i) => s === since + 1 + i) };
}

const before = await count(), quiet = await count();
const idle = quiet - before;                               // what the simulator does by itself in the same time
const fans = await Promise.all(Array.from({ length: FANS }, comeBack));
const used = (await count()) - quiet;
const times = fans.map((f) => f.ms).sort((a, b) => a - b);
console.log({ fans: FANS, "everyone got every missed ball, in order": fans.every((f) => f.ok), "slowest fan (ms)": times.at(-1),
  "typical fan (ms)": times[FANS >> 1], ...(local ? { "database transactions": used, "of which would happen anyway (about)": idle } : {}) });
process.exit(0);

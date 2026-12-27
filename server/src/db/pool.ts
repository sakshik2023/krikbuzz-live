import { readFileSync } from "node:fs";
import pg from "pg";
import type { BallMessage } from "../engine/simulator.js";

const url = process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:15432/postgres";
export const pool = new pg.Pool({ connectionString: url });
pool.on("error", (err) => console.error("database connection lost", err.message));

// The .sql file stays in src/, and both "dev" and "start" run from the server folder.
export async function migrate() {
  await pool.query(readFileSync("src/db/schema.sql", "utf8"));
}

export async function ballsSince(matchId: string, since: number) {
  const { rows } = await pool.query(
    "SELECT seq, data FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq", [matchId, since]);
  return rows.map((r) => ({ type: "ball" as const, matchId, seq: r.seq as number, ...r.data }));
}

// Every ball of the match being played now, oldest first.
export async function currentBalls(matchId: string): Promise<BallMessage[]> {
  const { rows } = await pool.query(
    `SELECT b.seq, b.data FROM balls b JOIN matches m ON m.id = b.match_id
     WHERE b.match_id = $1 AND (b.data->>'cycle')::int = (m.state->>'cycle')::int ORDER BY b.seq`, [matchId]);
  return rows.map((r) => ({ type: "ball" as const, matchId, seq: r.seq, ...r.data }));
}

import { readFileSync } from "node:fs";
import pg from "pg";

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

// ENGINE 1, database side: players are kept in PostgreSQL and read back at start.
// Change a rating in the table and restart to see its effect.
import { existsSync, readFileSync } from "node:fs";
import { pool } from "../db/pool.js";
import { TEAMS } from "./data.js";

export async function loadPlayers() {
  const counted: Record<string, { batting?: number; bowling?: number }> =
    existsSync("ratings.json") ? JSON.parse(readFileSync("ratings.json", "utf8")) : {};
  for (const team of TEAMS) {
    for (const p of team.players) {
      const found = counted[p.cricsheet];
      // Ratings counted from real matches replace the stored ones; demo ratings never overwrite.
      const { rows } = await pool.query(
        `INSERT INTO players (name, team, batting, bowling) VALUES ($1, $2, $3, $4)
         ON CONFLICT (name) DO UPDATE SET batting = COALESCE($5, players.batting), bowling = COALESCE($6, players.bowling)
         RETURNING batting, bowling`,
        [p.name, team.name, found?.batting ?? p.batting, found?.bowling ?? p.bowling, found?.batting ?? null, found?.bowling ?? null]);
      p.batting = rows[0].batting;
      p.bowling = rows[0].bowling;
    }
  }
}

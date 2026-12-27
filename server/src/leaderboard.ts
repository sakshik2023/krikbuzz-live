// The leaderboard is asked for by every open screen, so one database answer is shared for 2 seconds.
import { pool } from "./db/pool.js";
import { shared } from "./shared.js";

export const leaderboard = (matchId: string) => shared(`${matchId}:leaderboard`, async () => {
  const { rows } = await pool.query(
    `SELECT u.id AS "userId", u.name, COALESCE(SUM(p.points), 0)::int AS points, COUNT(*)::int AS predictions
     FROM predictions p JOIN users u ON u.id = p.user_id WHERE p.match_id = $1
     GROUP BY u.id, u.name ORDER BY points DESC, u.id LIMIT 50`, [matchId]);
  return rows.map((row, i) => ({ rank: i + 1, ...row }));
}, 2000);

// The leaderboard is asked for by every open screen, so one database answer is shared for 2 seconds.
import { pool } from "./db/pool.js";

const cache = new Map<string, { at: number; rows: Promise<object[]> }>();
export const clearLeaderboard = (matchId: string) => cache.delete(matchId);

export function leaderboard(matchId: string) {
  const hit = cache.get(matchId);
  if (hit && Date.now() - hit.at < 2000) return hit.rows;
  const rows = pool.query(
    `SELECT u.id AS "userId", u.name, COALESCE(SUM(p.points), 0)::int AS points, COUNT(*)::int AS predictions
     FROM predictions p JOIN users u ON u.id = p.user_id WHERE p.match_id = $1
     GROUP BY u.id, u.name ORDER BY points DESC, u.id LIMIT 50`, [matchId])
    .then((r) => r.rows.map((row, i) => ({ rank: i + 1, ...row })));
  cache.set(matchId, { at: Date.now(), rows });
  rows.catch(() => cache.delete(matchId));
  return rows;
}

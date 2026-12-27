// With several servers, only one may bowl. The one holding this database lock is that server.
// If it stops, the lock is freed and another server takes over within 3 seconds.
import { pool } from "../db/pool.js";

export async function runAsLeader(start: () => void, stop: () => unknown) {
  try {
    const client = await pool.connect();
    const { rows } = await client.query("SELECT pg_try_advisory_lock(4242) AS ok");
    if (rows[0].ok) {
      client.once("error", () => { stop(); client.release(true); setTimeout(() => runAsLeader(start, stop), 3000); });
      console.log("this server runs the simulator");
      start();
      return;                                        // keep the connection: it holds the lock
    }
    client.release();
  } catch (err) {
    console.error("leader check failed", (err as Error).message);
  }
  setTimeout(() => runAsLeader(start, stop), 3000);
}

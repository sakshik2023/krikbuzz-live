// "At most `max` times in `ms`", for one key such as chat:7. With Redis the count is shared by all servers.
import { randomUUID } from "node:crypto";
import { redis } from "./redis.js";

export const MINUTE = 60_000, DAY = 86_400_000;

const recent = new Map<string, { times: number[]; ms: number }>();
// Forget keys that are no longer needed, so the list cannot grow forever.
setInterval(() => {
  for (const [key, { times, ms }] of recent) if (Date.now() - times.at(-1)! > ms) recent.delete(key);
}, MINUTE).unref();

// One script, so two servers cannot both use the last free place.
const SCRIPT = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, ARGV[1] - ARGV[3])
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[4]) then return 0 end
redis.call('ZADD', KEYS[1], ARGV[1], ARGV[2])
redis.call('PEXPIRE', KEYS[1], ARGV[3])
return 1`;

export async function allow(key: string, max: number, ms: number): Promise<boolean> {
  const now = Date.now();
  if (redis) return (await redis.eval(SCRIPT, { keys: [key], arguments: [String(now), randomUUID(), String(ms), String(max)] })) === 1;
  const times = (recent.get(key)?.times ?? []).filter((t) => now - t < ms);
  if (times.length >= max) return false;                   // a refused try is not counted
  recent.set(key, { times: [...times, now], ms });
  return true;
}

// 5 messages per 10 seconds per fan. With Redis the count is shared by all servers.
import { randomUUID } from "node:crypto";
import { redis } from "./redis.js";

const RECENT = new Map<number, number[]>();
const SCRIPT = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, ARGV[1] - 10000)
if redis.call('ZCARD', KEYS[1]) >= 5 then return 0 end
redis.call('ZADD', KEYS[1], ARGV[1], ARGV[2])
redis.call('PEXPIRE', KEYS[1], 10000)
return 1`;

export async function allowChat(userId: number): Promise<boolean> {
  const now = Date.now();
  if (redis) return (await redis.eval(SCRIPT, { keys: [`chat:${userId}`], arguments: [String(now), randomUUID()] })) === 1;
  const times = (RECENT.get(userId) ?? []).filter((t) => now - t < 10000);
  if (times.length >= 5) return false;
  RECENT.set(userId, [...times, now]);
  return true;
}

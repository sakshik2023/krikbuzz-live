// Redis is only needed when two or more app servers run. Without REDIS_URL everything stays in memory.
import { createClient } from "redis";

export const redis = process.env.REDIS_URL ? createClient({ url: process.env.REDIS_URL }) : null;
if (redis) {
  redis.on("error", (err) => console.error("redis:", err.message));
  await redis.connect();
}

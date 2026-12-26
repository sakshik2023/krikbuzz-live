// A PostgreSQL for your own computer, no installer needed. Leave it running; Ctrl+C stops it.
import { existsSync } from "node:fs";
import EmbeddedPostgres from "embedded-postgres";

const db = new EmbeddedPostgres({ databaseDir: ".pgdata", port: 15432, user: "postgres",
  password: "postgres", persistent: true, initdbFlags: ["--encoding=UTF8", "--locale=C"], createPostgresUser: process.getuid?.() === 0 });
if (!existsSync(".pgdata/PG_VERSION")) await db.initialise();
await db.start();
console.log("database ready on port 15432");
process.on("SIGINT", async () => { await db.stop(); process.exit(0); });

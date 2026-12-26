import { createServer } from "node:http";
import express, { type ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { addCommentary } from "./ai/commentary.js";
import { aiAvailable } from "./ai/llm.js";
import { migrate } from "./db/pool.js";
import { createSimulator } from "./engine/simulator.js";
import { auth, createAdmin } from "./routes/auth.js";
import { matchRoutes } from "./routes/matches.js";
import { realMatches } from "./routes/realMatches.js";
import { createHub } from "./ws/hub.js";

await migrate();
await createAdmin();

const app = express();
const server = createServer(app);
const hub = createHub(server);
const simulator = createSimulator((ball) => {
  hub.publishBall(ball);
  addCommentary(ball, hub).catch((err) => console.warn("commentary failed", err.message));   // not awaited
});

app.use(express.json({ limit: "10kb" }));
app.use(express.static("public"));                     // the built website
app.get("/api/health", (_req, res) => { res.json({ status: "ok" }); });
app.use("/api/auth", auth);
app.use("/api/real-matches", realMatches);
app.use("/api/matches", matchRoutes(hub, simulator.bowl));

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) { res.status(400).json({ error: `Check: ${err.issues.map((i) => i.path.join(".") || "body").join(", ")}` }); return; }
  if (err.status && err.status < 500) { res.status(err.status).json({ error: "Bad request" }); return; }
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
};
app.use(onError);

simulator.start();
const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log(`http://localhost:${port}  (AI ${aiAvailable ? "on" : "off: using built-in fallbacks"})`));

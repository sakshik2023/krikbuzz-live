// Batting and bowling ratings (0 to 100) from Cricsheet T20 matches. Writes ratings.json.
// Run: npm run ratings   (uses the .json files in scripts/data)
// The formula is our own model, not an official cricket one.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TEAMS } from "../src/engine/data.js";

const folder = process.argv[2];
if (!folder) throw new Error("usage: tsx scripts/buildRatings.ts <folder>");

const wanted = new Set(TEAMS.flatMap((t) => t.players.map((p) => p.cricsheet)));
const bat = new Map<string, { runs: number; balls: number; outs: number; boundary: number; innings: number[] }>();
const bowl = new Map<string, { runs: number; balls: number; wickets: number; dots: number }>();

for (const file of readdirSync(folder).filter((f) => f.endsWith(".json"))) {
  const match = JSON.parse(readFileSync(join(folder, file), "utf8"));
  for (const innings of match.innings ?? []) {
    if (innings.super_over) continue;
    const thisInnings = new Map<string, number>();
    for (const d of (innings.overs ?? []).flatMap((o: any) => o.deliveries)) {
      const wides = d.extras?.wides ?? 0, noballs = d.extras?.noballs ?? 0;
      if (wanted.has(d.batter) && !wides) {
        const s = bat.get(d.batter) ?? { runs: 0, balls: 0, outs: 0, boundary: 0, innings: [] };
        s.balls++; s.runs += d.runs.batter;
        if (d.runs.batter === 4 || d.runs.batter === 6) s.boundary += d.runs.batter;
        bat.set(d.batter, s);
        thisInnings.set(d.batter, (thisInnings.get(d.batter) ?? 0) + d.runs.batter);
      }
      for (const w of d.wickets ?? []) { const s = bat.get(w.player_out); if (s) s.outs++; }
      if (wanted.has(d.bowler)) {
        const s = bowl.get(d.bowler) ?? { runs: 0, balls: 0, wickets: 0, dots: 0 };
        s.runs += d.runs.batter + wides + noballs;
        if (!wides && !noballs) { s.balls++; if (d.runs.total === 0) s.dots++; }
        s.wickets += (d.wickets ?? []).filter((w: any) => !["run out", "retired hurt", "retired out", "obstructing the field"].includes(w.kind)).length;
        bowl.set(d.bowler, s);
      }
    }
    for (const [name, runs] of thisInnings) bat.get(name)!.innings.push(runs);
  }
}

// Turn a value into 0..100. "worst" may be larger than "best" (economy: lower is better).
const scale = (v: number, worst: number, best: number) => Math.min(Math.max(((v - worst) / (best - worst)) * 100, 0), 100);
const ratings: Record<string, { batting?: number; bowling?: number }> = {};
for (const name of wanted) {
  const b = bat.get(name), w = bowl.get(name), r: { batting?: number; bowling?: number } = {};
  if (b && b.balls >= 100) {                                       // too few balls says nothing
    r.batting = Math.round(
      0.35 * scale((100 * b.runs) / b.balls, 90, 170) + 0.25 * scale(b.runs / Math.max(b.outs, 1), 10, 45) +
      0.20 * scale(b.runs ? b.boundary / b.runs : 0, 0.3, 0.7) +
      0.20 * scale(b.innings.filter((n) => n >= 20).length / b.innings.length, 0.2, 0.65));
  }
  if (w && w.balls >= 120 && w.wickets > 0) {
    r.bowling = Math.round(
      0.30 * scale((6 * w.runs) / w.balls, 10.5, 6) + 0.25 * scale(w.runs / w.wickets, 40, 15) +
      0.25 * scale(w.balls / w.wickets, 30, 12) + 0.20 * scale(w.dots / w.balls, 0.2, 0.5));
  }
  ratings[name] = r;
  console.log(name.padEnd(18), "batting balls", b?.balls ?? 0, "->", r.batting ?? "demo", "| bowling balls", w?.balls ?? 0, "->", r.bowling ?? "demo");
}
writeFileSync("ratings.json", JSON.stringify(ratings, null, 1));

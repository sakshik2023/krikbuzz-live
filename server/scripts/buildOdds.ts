// Counts what happened on every ball of real T20 matches and writes odds.json.
// Run: npx tsx buildOdds.ts <folder of Cricsheet .json files>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const folder = process.argv[2];
if (!folder) throw new Error("usage: npx tsx buildOdds.ts <folder>");

type Phase = "powerplay" | "middle" | "death";
const counts: Record<Phase, Map<string, number>> = {
  powerplay: new Map(), middle: new Map(), death: new Map(),
};

for (const file of readdirSync(folder).filter((f) => f.endsWith(".json"))) {
  const match = JSON.parse(readFileSync(join(folder, file), "utf8"));
  for (const innings of match.innings ?? []) {
    if (innings.super_over) continue;
    for (const over of innings.overs ?? []) {
      // over.over starts at 0
      const phase: Phase = over.over < 6 ? "powerplay" : over.over < 15 ? "middle" : "death";
      for (const d of over.deliveries) {
        const wicket = d.wickets?.find((w: any) => !["retired hurt", "retired not out"].includes(w.kind));
        const ball = {
          bat: d.runs.batter,
          wides: d.extras?.wides ?? 0,
          noballs: d.extras?.noballs ?? 0,
          byes: d.extras?.byes ?? 0,
          legbyes: d.extras?.legbyes ?? 0,
          wicket: wicket?.kind ?? null,
          nonStrikerOut: wicket ? wicket.player_out === d.non_striker : false,
        };
        const key = JSON.stringify(ball);
        counts[phase].set(key, (counts[phase].get(key) ?? 0) + 1);
      }
    }
  }
}

const odds = Object.fromEntries(
  Object.entries(counts).map(([phase, m]) => [
    phase,
    [...m].map(([key, count]) => ({ ...JSON.parse(key), count })),
  ]),
);
writeFileSync("odds.json", JSON.stringify(odds));
for (const [phase, m] of Object.entries(counts)) {
  console.log(phase, [...m.values()].reduce((a, b) => a + b, 0), "balls");
}

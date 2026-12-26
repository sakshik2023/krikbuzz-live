// "Ask the match". The AI may only say WHAT is being asked. Every number is counted by this code
// from saved balls, so the answer cannot be invented.
import { TEAMS } from "../engine/data.js";
import type { NextBall } from "../engine/probability.js";
import type { BallMessage } from "../engine/simulator.js";
import { askAi } from "./llm.js";

const INTENTS = ["score", "run_rate", "target", "batter", "bowler", "top_scorer", "top_bowler",
  "last_over", "last_wicket", "fours", "sixes", "extras", "unknown"] as const;
type Intent = (typeof INTENTS)[number];
export type Question = { intent: Intent; player: string | null; innings: number | null };
export type Answer = { answer: string; proof: number[] };

const PLAYERS = TEAMS.flatMap((t) => t.players.map((p) => p.name));
const REFUSE: Answer = { answer: "I can't answer that from this match's data.", proof: [] };

export function findPlayer(text: string): string | null {
  const t = text.toLowerCase();
  const hits = PLAYERS.filter((p) => t.includes(p.toLowerCase()) ||
    p.toLowerCase().split(" ").some((part) => new RegExp(`\\b${part}\\b`).test(t)));
  return hits.length === 1 ? hits[0] : null;
}

// Words we understand. Any other word (say, a player who is not here) makes the simple reader refuse.
const KNOWN = new Set(("a an the is are was were what whats s how many much who has have had did does do of in on for to by " +
  "and now current currently so far this match innings first second last over overs ball balls run runs rate score scored " +
  "wicket wickets lost fall fell out dismissed four fours six sixes boundary boundaries extras wides target need needed " +
  "required chase top most highest best scorer bowler batter batsman taken took hit conceded figures bowling batting " +
  "economy strike team total tell me show " + [...PLAYERS, ...TEAMS.map((t) => t.name)].join(" ")).toLowerCase().split(/\s+/));

export function readQuestion(text: string): Question {
  const q = text.toLowerCase();
  const player = findPlayer(q);
  const innings = /first innings|india/.test(q) ? 1 : /second innings|australia/.test(q) ? 2 : null;
  const words = q.replace(/'/g, " ").match(/[a-z0-9]+/g) ?? [];
  let intent: Intent = "unknown";
  if (words.every((w) => KNOWN.has(w))) {
    if (player) intent = /bowl|wicket|conceded|figures|economy/.test(q) ? "bowler" : "batter";
    else if (/(top|most|highest|best).*(scor|run|bat)/.test(q)) intent = "top_scorer";
    else if (/(top|most|best).*(wicket|bowl)/.test(q)) intent = "top_bowler";
    else if (/last over/.test(q)) intent = "last_over";
    else if (/last wicket/.test(q)) intent = "last_wicket";
    else if (/target|need|required|chase/.test(q)) intent = "target";
    else if (/run rate/.test(q)) intent = "run_rate";
    else if (/six/.test(q)) intent = "sixes";
    else if (/four|boundar/.test(q)) intent = "fours";
    else if (/extras|wides/.test(q)) intent = "extras";
    else if (/score|runs|wickets|overs|total/.test(q)) intent = "score";
  }
  return { intent, player, innings };
}

async function understand(text: string): Promise<Question> {
  // Questions about the future or other matches are never answered.
  if (/\b(will|predict|chance|win probability|career|history|yesterday|tomorrow|last (match|year|season)|19\d\d|20\d\d)\b/i.test(text))
    return { intent: "unknown", player: null, innings: null };
  const reply = await askAi(
    `Classify a cricket question about the current match. Reply with JSON only: {"intent": one of ${JSON.stringify(INTENTS)}, "player": the player name written in the question or null, "innings": 1, 2 or null}. India bats in innings 1, Australia in innings 2. Use "unknown" if it is not clearly one of these.`,
    JSON.stringify({ question: text }));
  if (reply) {
    try {
      const j = JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1));
      if (INTENTS.includes(j.intent)) {
        const player = j.player ? findPlayer(String(j.player)) : null;
        if (j.player && !player) return { intent: "unknown", player: null, innings: null };
        return { intent: j.intent, player, innings: j.innings === 1 || j.innings === 2 ? j.innings : null };
      }
    } catch { /* fall back to the simple reader */ }
  }
  return readQuestion(text);
}

const sum = (list: BallMessage[], f: (b: BallMessage) => number) => list.reduce((n, b) => n + f(b), 0);
const bowlerWicket = (b: BallMessage) => Boolean(b.wicket && b.wicket !== "run out");
const answerWith = (answer: string, balls: BallMessage[]): Answer => ({ answer, proof: balls.slice(-12).map((b) => b.seq) });

// balls = every ball of the current match, oldest first
export function answerQuestion(q: Question, balls: BallMessage[]): Answer {
  if (q.intent === "unknown" || balls.length === 0) return REFUSE;
  const latest = balls.at(-1)!;
  const scoped = q.innings ? balls.filter((b) => b.innings === q.innings) : balls;
  if (scoped.length === 0) return { answer: "That innings has not started yet.", proof: [] };
  const end = scoped.at(-1)!;                                  // latest ball of the innings asked about

  switch (q.intent) {
    case "score":
      return answerWith(`${end.battingTeam} are ${end.score}/${end.wickets} after ${end.overs} overs.`, [end]);
    case "run_rate":
      return answerWith(`${end.battingTeam}'s run rate is ${end.runRate}.`, [end]);
    case "target":
      if (!latest.target) return { answer: "There is no target yet: the first innings is in progress.", proof: [latest.seq] };
      return answerWith(`The target is ${latest.target}. ${latest.battingTeam} need ${Math.max(latest.target - latest.score, 0)} more runs.`, [latest]);
    case "batter": {
      if (!q.player) return REFUSE;
      const faced = balls.filter((b) => b.striker === q.player && b.extras.wides === 0);
      if (!faced.length) return { answer: `${q.player} has not faced a ball in this match.`, proof: [] };
      const out = balls.find((b) => b.playerOut === q.player);
      return answerWith(`${q.player} has ${sum(faced, (b) => b.batterRuns)} runs from ${faced.length} balls (${faced.filter((b) => b.batterRuns === 4).length} fours, ${faced.filter((b) => b.batterRuns === 6).length} sixes)${out ? `, out ${out.wicket}` : ", not out"}.`,
        out ? [...faced, out] : faced);
    }
    case "bowler": {
      if (!q.player) return REFUSE;
      const bowled = balls.filter((b) => b.bowler === q.player);
      if (!bowled.length) return { answer: `${q.player} has not bowled in this match.`, proof: [] };
      const legal = bowled.filter((b) => b.isLegal).length;
      return answerWith(`${q.player}: ${bowled.filter(bowlerWicket).length} wickets for ${sum(bowled, (b) => b.batterRuns + b.extras.wides + b.extras.noballs)} runs in ${Math.floor(legal / 6)}.${legal % 6} overs.`, bowled);
    }
    case "top_scorer":
    case "top_bowler": {
      const totals = new Map<string, number>();
      for (const b of scoped) {
        const name = q.intent === "top_scorer" ? b.striker : b.bowler;
        totals.set(name, (totals.get(name) ?? 0) + (q.intent === "top_scorer" ? b.batterRuns : bowlerWicket(b) ? 1 : 0));
      }
      const best = Math.max(...totals.values());
      const names = [...totals].filter(([, n]) => n === best).map(([name]) => name);
      if (q.intent === "top_bowler" && best === 0) return { answer: "No bowler has taken a wicket yet.", proof: [] };
      return answerWith(`${names.join(" and ")} with ${best} ${q.intent === "top_scorer" ? "runs" : "wickets"}.`,
        scoped.filter((b) => names.includes(q.intent === "top_scorer" ? b.striker : b.bowler)));
    }
    case "last_over": {
      const same = (a: BallMessage, b: BallMessage) => a.innings === b.innings && a.over === b.over;
      const complete = scoped.findLast((b) => b.isLegal && b.ball === 6);
      if (!complete) return { answer: "No over has been completed yet.", proof: [] };
      const over = scoped.filter((b) => same(b, complete));
      return answerWith(`Over ${complete.over}: ${sum(over, (b) => b.totalRuns)} runs and ${over.filter((b) => b.wicket).length} wickets, bowled by ${complete.bowler}.`, over);
    }
    case "last_wicket": {
      const w = scoped.findLast((b) => b.wicket);
      return w ? answerWith(`${w.playerOut} was out (${w.wicket}), bowled by ${w.bowler}, at ${w.score}/${w.wickets}.`, [w])
        : { answer: "No wicket has fallen yet.", proof: [] };
    }
    case "fours":
    case "sixes": {
      const hits = scoped.filter((b) => b.batterRuns === (q.intent === "fours" ? 4 : 6));
      return answerWith(`${hits.length} ${q.intent} ${q.innings ? "in that innings" : "in this match"}.`, hits);
    }
    case "extras": {
      const extra = scoped.filter((b) => b.totalRuns > b.batterRuns);
      return answerWith(`${sum(extra, (b) => b.totalRuns - b.batterRuns)} extra runs ${q.innings ? "in that innings" : "in this match"}.`, extra);
    }
  }
}

// The future is never known. For the next ball we can only give the engine's chances.
export const asksNextBall = (text: string) => /\bnext (ball|delivery)\b/i.test(text);
export const nextBallAnswer = (n: NextBall): Answer => ({ proof: [], answer:
  `Nobody knows for sure. Chances for ball ${n.ball} of innings ${n.innings}${n.freeHit ? " (free hit)" : ""}: ` +
  n.chances.filter((c) => c.percent > 0).map((c) => `${c.label} ${c.percent}%`).join(", ") + "." });

export async function ask(text: string, balls: BallMessage[], next: NextBall) {
  if (asksNextBall(text)) return nextBallAnswer(next);
  return answerQuestion(await understand(text), balls);
}

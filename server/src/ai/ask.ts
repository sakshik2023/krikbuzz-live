// "Ask the match". The AI may only say WHAT is being asked. Every number is counted by this code
// from saved balls, so the answer cannot be invented.
import { TEAMS } from "../engine/data.js";
import type { NextBall } from "../engine/probability.js";
import { cardOf, economy, oversOf, strikeRate, type InningsCard } from "../engine/scorecard.js";
import type { BallMessage } from "../engine/simulator.js";
import { askAi } from "./llm.js";

const INTENTS = ["score", "run_rate", "target", "batter", "bowler", "top_scorer", "top_bowler",
  "last_over", "last_wicket", "fours", "sixes", "extras", "most_fours", "most_sixes", "dot_balls", "over_runs", "powerplay",
  "at_the_crease", "current_bowler", "partnership", "fall_of_wickets", "situation", "unknown"] as const;
type Intent = (typeof INTENTS)[number];
export type Question = { intent: Intent; player: string | null; innings: number | null; over?: number | null };
export type Answer = { answer: string; proof: number[] };

const PLAYERS = TEAMS.flatMap((t) => t.players.map((p) => p.name));
const REFUSE: Answer = { proof: [], answer: "I can't answer that from this match's data. " +
  "Try the score, a player in this match, an over, the partnership or the chase." };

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
  "economy strike team total tell me show batting crease partnership dot dots powerplay winning ahead situation happening " +
  "scoring standing figure number individual he she they their at now balls hits hitter faced facing left remaining under with " + [...PLAYERS, ...TEAMS.map((t) => t.name)].join(" ")).toLowerCase().split(/\s+/));

export function readQuestion(text: string): Question {
  const q = text.toLowerCase();
  const player = findPlayer(q);
  const innings = /first innings|india/.test(q) ? 1 : /second innings|australia/.test(q) ? 2 : null;
  const over = Number(q.match(/\bover (\d{1,2})\b/)?.[1] ?? q.match(/\b(\d{1,2})(?:st|nd|rd|th) over\b/)?.[1]) || null;
  const words = q.replace(/'/g, " ").match(/[a-z0-9]+/g) ?? [];
  let intent: Intent = "unknown";
  if (words.every((w) => KNOWN.has(w) || (over && /^\d{1,2}(st|nd|rd|th)?$/.test(w)))) {
    if (player) intent = /bowl|wicket|conceded|figures|economy/.test(q) ? "bowler" : "batter";
    else if (/most (sixes|six)/.test(q)) intent = "most_sixes";
    else if (/most (fours|four|boundar)/.test(q)) intent = "most_fours";
    else if (/fall of|wickets fell/.test(q)) intent = "fall_of_wickets";
    else if (/partnership/.test(q)) intent = "partnership";
    else if (/powerplay/.test(q)) intent = "powerplay";
    else if (/\bdots?\b/.test(q)) intent = "dot_balls";
    else if (over) intent = "over_runs";
    else if (/who.*(is|s|are) (now |currently )?(batting|at the crease)/.test(q)) intent = "at_the_crease";
    else if (/who.*(is|s) (now |currently )?bowling|current bowler/.test(q)) intent = "current_bowler";
    else if (/winning|ahead|situation|happening/.test(q)) intent = "situation";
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
  return { intent, player, innings, over };
}

// "How many sixes did Kohli hit?" is a question about Kohli, whatever type the AI gave it.
const ABOUT_A_PLAYER: Intent[] = ["score", "run_rate", "fours", "sixes", "most_fours", "most_sixes", "top_scorer"];
export function tidy(q: Question): Question {
  return q.player && ABOUT_A_PLAYER.includes(q.intent) ? { ...q, intent: "batter" } : q;
}

async function understand(text: string, mayUseAi: () => Promise<boolean>): Promise<Question> {
  // Questions about the future or other matches are never answered.
  if (/\b(will|predict|chance|win probability|career|history|yesterday|tomorrow|last (match|year|season)|19\d\d|20\d\d)\b/i.test(text))
    return { intent: "unknown", player: null, innings: null };
  const reply = await mayUseAi() && await askAi(
    `Classify a cricket question about the current match. Reply with JSON only: {"intent": one of ${JSON.stringify(INTENTS)}, "player": the player name written in the question or null, "innings": 1, 2 or null, "over": the over number (1 to 20) if one is asked about or null}. India bats in innings 1, Australia in innings 2. The question can be in any language. "batter" is for a player's runs, balls, sixes or strike rate; "bowler" is for a player's wickets or economy; "situation" is for who is ahead. Use "unknown" if it is not clearly one of these.`,
    JSON.stringify({ question: text }));
  if (reply) {
    try {
      const j = JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1));
      if (INTENTS.includes(j.intent)) {
        const player = j.player ? findPlayer(String(j.player)) : null;
        if (j.player && !player) return { intent: "unknown", player: null, innings: null };
        return tidy({ intent: j.intent, player, innings: j.innings === 1 || j.innings === 2 ? j.innings : null,
          over: Number.isInteger(j.over) && j.over >= 1 && j.over <= 20 ? j.over : null });
      }
    } catch { /* fall back to the simple reader */ }
  }
  return tidy(readQuestion(text));
}

const sum = (list: BallMessage[], f: (b: BallMessage) => number) => list.reduce((n, b) => n + f(b), 0);
const bowlerWicket = (b: BallMessage) => Boolean(b.wicket && b.wicket !== "run out");
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const answerWith = (answer: string, balls: BallMessage[]): Answer => ({ answer, proof: balls.slice(-12).map((b) => b.seq) });

// balls = every ball of the current match, oldest first
export function answerQuestion(q: Question, balls: BallMessage[]): Answer {
  if (q.intent === "unknown" || balls.length === 0) return REFUSE;
  const latest = balls.at(-1)!;
  const scoped = q.innings ? balls.filter((b) => b.innings === q.innings) : balls;
  if (scoped.length === 0) return { answer: "That innings has not started yet.", proof: [] };
  const end = scoped.at(-1)!;                                  // latest ball of the innings asked about
  const inInnings = scoped.filter((b) => b.innings === end.innings);
  const card = cardOf(balls);                                  // the same scorecard the fans see
  const inn: InningsCard = card.innings.find((i) => i.innings === end.innings)!;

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
      const line = card.innings.flatMap((i) => i.batters).find((x) => x.name === q.player);
      if (!line) return { answer: `${q.player} has not batted in this match.`, proof: [] };
      const out = balls.find((b) => b.playerOut === q.player);
      return answerWith(`${line.name} has ${plural(line.runs, "run")} from ${plural(line.balls, "ball")} (${plural(line.fours, "four")}, ` +
        `${line.sixes} six${line.sixes === 1 ? "" : "es"}), strike rate ${strikeRate(line)}, ${line.out ? `out ${line.out}` : "not out"}.`,
        out && !faced.includes(out) ? [...faced, out] : faced);
    }
    case "bowler": {
      if (!q.player) return REFUSE;
      const bowled = balls.filter((b) => b.bowler === q.player);
      const line = card.innings.flatMap((i) => i.bowlers).find((x) => x.name === q.player);
      if (!line) return { answer: `${q.player} has not bowled in this match.`, proof: [] };
      return answerWith(`${line.name}: ${plural(line.wickets, "wicket")} for ${plural(line.runs, "run")} in ${oversOf(line.balls)} overs, economy ${economy(line)}.`, bowled);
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
      return answerWith(`Over ${complete.over}: ${plural(sum(over, (b) => b.totalRuns), "run")} and ${plural(over.filter((b) => b.wicket).length, "wicket")}, bowled by ${complete.bowler}.`, over);
    }
    case "last_wicket": {
      const w = scoped.findLast((b) => b.wicket);
      return w ? answerWith(`${w.playerOut} was out (${w.wicket}), bowler ${w.bowler}, at ${w.score}/${w.wickets}.`, [w])
        : { answer: "No wicket has fallen yet.", proof: [] };
    }
    case "fours":
    case "sixes": {
      const hits = scoped.filter((b) => b.batterRuns === (q.intent === "fours" ? 4 : 6));
      return answerWith(`${hits.length} ${q.intent} ${q.innings ? "in that innings" : "in this match"}.`, hits);
    }
    case "most_fours":
    case "most_sixes": {
      const key = q.intent === "most_fours" ? "fours" : "sixes";
      const lines = card.innings.filter((i) => !q.innings || i.innings === q.innings).flatMap((i) => i.batters);
      const best = Math.max(...lines.map((l) => l[key]));
      if (best === 0) return { answer: `Nobody has hit any ${key} yet.`, proof: [] };
      const names = lines.filter((l) => l[key] === best).map((l) => l.name);
      return answerWith(`${names.join(" and ")} with ${best} ${best === 1 ? (key === "fours" ? "four" : "six") : key}.`,
        scoped.filter((b) => names.includes(b.striker) && b.batterRuns === (key === "fours" ? 4 : 6)));
    }
    case "dot_balls": {
      const dots = (q.player ? balls.filter((b) => b.bowler === q.player || b.striker === q.player) : scoped)
        .filter((b) => b.isLegal && b.totalRuns === 0);
      return answerWith(`${plural(dots.length, "dot ball")}${q.player ? ` involving ${q.player}` : ""} ${q.innings ? "in that innings" : "in this match"}.`, dots);
    }
    case "over_runs": {
      if (!q.over) return REFUSE;
      const over = inInnings.filter((b) => b.over === q.over);
      if (!over.length) return { answer: `Over ${q.over} of ${end.battingTeam}'s innings has not been bowled.`, proof: [] };
      const done = over.some((b) => b.isLegal && b.ball === 6);
      return answerWith(`Over ${q.over} of ${end.battingTeam}'s innings: ${plural(sum(over, (b) => b.totalRuns), "run")} and ` +
        `${plural(over.filter((b) => b.wicket).length, "wicket")}, bowled by ${over[0].bowler}${done ? "" : " (over not complete)"}.`, over);
    }
    case "powerplay": {
      const first = inInnings.filter((b) => b.over <= 6);
      return answerWith(`${end.battingTeam} ${end.over > 6 ? "made" : "have"} ${plural(sum(first, (b) => b.totalRuns), "run")} for ` +
        `${plural(first.filter((b) => b.wicket).length, "wicket")} in the powerplay (overs 1 to 6)${end.over > 6 ? "" : " so far"}.`, first);
    }
    case "at_the_crease": {
      const s = balls.at(-1)!;
      const now = card.innings.at(-1)!.batters.filter((b) => !b.out && [s.striker, s.nonStriker].includes(b.name));
      return answerWith(now.length ? `${now.map((b) => `${b.name} ${b.runs} (${b.balls})`).join(" and ")} for ${s.battingTeam}` +
        `${now.length === 1 ? ". A new batter is coming in." : "."}` : "The innings is over.", [s]);
    }
    case "current_bowler": {
      const line = card.innings.at(-1)!.bowlers.find((b) => b.name === latest.bowler)!;
      return answerWith(`${line.name} bowled the latest ball: ${plural(line.wickets, "wicket")} for ${plural(line.runs, "run")} in ${oversOf(line.balls)} overs.`, [latest]);
    }
    case "partnership":
      return answerWith(`The current partnership for ${inn.team} is ${plural(inn.partnership.runs, "run")} from ${plural(inn.partnership.balls, "ball")}.`,
        inInnings.slice(inInnings.findLastIndex((b) => b.wicket) + 1));
    case "fall_of_wickets":
      return inn.falls.length
        ? { answer: `${inn.team}: ${inn.falls.map((f) => `${f.score}/${f.wicket} (${f.player}, ${f.overs})`).join(", ")}.`, proof: inn.falls.map((f) => f.seq) }
        : { answer: `No ${inn.team} wicket has fallen yet.`, proof: [] };
    case "situation": {
      if (!latest.target) return answerWith(`It is still the first innings: ${latest.battingTeam} are ${latest.score}/${latest.wickets} after ${latest.overs} overs.`, [latest]);
      const [o, extra] = latest.overs.split(".").map(Number);
      const left = 120 - (o * 6 + extra), need = latest.target - latest.score;
      const other = TEAMS[2 - latest.innings].name;
      if (need <= 0) return answerWith(`${latest.battingTeam} won.`, [latest]);
      if (left === 0 || latest.wickets === 10) return answerWith(need === 1 ? "The match is tied." : `${other} won by ${plural(need - 1, "run")}.`, [latest]);
      return answerWith(`${latest.battingTeam} need ${plural(need, "run")} from ${plural(left, "ball")} with ${plural(10 - latest.wickets, "wicket")} left. ` +
        `Their run rate is ${latest.runRate} and they need ${((need * 6) / left).toFixed(2)} an over.`, [latest]);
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

// mayUseAi says no when a fan has used their share of the free AI plan. The simple reader then takes over.
export async function ask(text: string, balls: BallMessage[], next: NextBall, mayUseAi = async () => true) {
  if (asksNextBall(text)) return nextBallAnswer(next);
  return answerQuestion(await understand(text, mayUseAi), balls);
}

export type User = { id: number; name: string; role: "fan" | "admin" };
export type Session = { token: string; user: User };
export type Target = { cycle: number; innings: number; over: number };
export type Ball = {
  type: "ball"; seq: number; cycle: number; innings: number; over: number; ball: number; battingTeam: string;
  striker: string; nonStriker: string; bowler: string; batterRuns: number; isLegal: boolean; extras: { wides: number; noballs: number; byes: number; legbyes: number }; totalRuns: number; wicket: string | null;
  score: number; wickets: number; overs: string; runRate: number; target: number | null; text: string;
  commentary?: string; commentaryBy?: "code" | "ai"; playerOut: string | null; open?: Target[]; next?: NextBallInfo;
};
export type NextBallInfo = { innings: number; ball: string; freeHit: boolean; chances: { label: string; percent: number }[] };
export type Features = { ai: boolean; alerts: boolean; realScores: boolean };
export type ChatMessage = { id: number; name: string; text: string };

export async function api<T>(path: string, body?: object, token?: string): Promise<T> {
  const res = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Request failed");
  return data as T;
}

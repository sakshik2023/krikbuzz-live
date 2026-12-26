import { useState, type KeyboardEvent, type ReactNode } from "react";
import type { Session } from "./api";
import { Admin } from "./components/Admin";
import { Alerts } from "./components/Alerts";
import { Ask } from "./components/Ask";
import { Auth } from "./components/Auth";
import { Chat } from "./components/Chat";
import { Feed } from "./components/Feed";
import { Leaderboard } from "./components/Leaderboard";
import { NextBall } from "./components/NextBall";
import { Predict } from "./components/Predict";
import { RealMatches } from "./components/RealMatches";
import { Scoreboard } from "./components/Scoreboard";
import { Summary } from "./components/Summary";
import { useLiveMatch } from "./useLiveMatch";

const saved = (): Session | null => {
  try { return JSON.parse(localStorage.getItem("session") ?? "null"); } catch { return null; }
};

const TABS = [["live", "Commentary"], ["play", "Predict"], ["chat", "Chat"], ["ask", "Ask"], ["real", "Scores"]] as const;
type Tab = (typeof TABS)[number][0];

export function App() {
  const { balls, chat, open, next, status, missed, dismissMissed } = useLiveMatch("demo");
  const [session, setSession] = useState<Session | null>(saved);
  // On a wide screen the commentary is always on the left, so start on Predict there.
  const [tab, setTab] = useState<Tab>(() => (window.matchMedia("(min-width: 860px)").matches ? "play" : "live"));
  const latest = balls[0];
  // Changes when an over starts and when it ends, which is when points are given.
  const refresh = `${latest?.innings}-${latest?.over}-${latest?.ball === 6 && latest?.isLegal}`;

  // True once no more balls can come in this innings.
  const ended = latest && (latest.wickets === 10 || latest.overs === "20.0" || (latest.target && latest.score >= latest.target));

  function login(s: Session | null) {
    setSession(s);
    try { s ? localStorage.setItem("session", JSON.stringify(s)) : localStorage.removeItem("session"); } catch { /* private mode */ }
  }

  function arrows(e: KeyboardEvent<HTMLElement>) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const buttons = [...e.currentTarget.querySelectorAll("button")].filter((b) => b.offsetParent);
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const to = buttons[(at + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length];
    to.focus(); to.click();
  }

  const panel = (id: Tab, children: ReactNode) => (
    <div id={`panel-${id}`} role="tabpanel" aria-labelledby={`tab-${id}`} className={`panel panel-${id}${tab === id ? " on" : ""}`}>{children}</div>
  );

  return (
    <>
      <header className="top">
        <h1><span className="logo" aria-hidden="true" />Krikbuzz Live</h1>
        {session
          ? <p>{session.user.name} <button className="ghost" onClick={() => login(null)}>Log out</button></p>
          : <button className="ghost" onClick={() => setTab("play")}>Sign in</button>}
      </header>

      <main>
        <Scoreboard balls={balls} status={status} />
        {session?.user.role === "admin" && <Admin token={session.token} />}
        {missed && <p className="banner" role="status">{missed} <button className="ghost" onClick={dismissMissed}>OK</button></p>}

        <div className={`layout${tab === "live" ? " show-live" : ""}`}>
          <nav className="tabs" role="tablist" aria-label="Match sections" onKeyDown={arrows}>
            {TABS.map(([id, label]) => (
              <button key={id} id={`tab-${id}`} role="tab" aria-selected={tab === id} aria-controls={`panel-${id}`}
                tabIndex={tab === id ? 0 : -1} className={`tab-${id}`} onClick={() => setTab(id)}>{label}</button>
            ))}
          </nav>

          {panel("live", <><Summary refresh={`${latest?.cycle}-${latest?.innings}-${Boolean(ended)}`} /><section><h2>Ball by ball</h2><Feed balls={balls} /></section></>)}
          <div className="side">
            {panel("play", <>
              {session ? <Predict open={open} session={session} refresh={refresh} /> : tab !== "ask" && <Auth onLogin={login} />}
              <NextBall next={next} />
              {session && <Alerts session={session} />}
              <Leaderboard refresh={refresh} />
            </>)}
            {panel("chat", <Chat messages={chat} session={session} onSignIn={() => setTab("play")} />)}
            {panel("ask", session ? <Ask session={session} /> : tab === "ask" && <Auth onLogin={login} />)}
            {panel("real", <section><h2>Real matches</h2><RealMatches active={tab === "real"} /></section>)}
          </div>
        </div>
      </main>
    </>
  );
}

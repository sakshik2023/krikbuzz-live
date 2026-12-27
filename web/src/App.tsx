import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Session } from "./api";
import { Admin } from "./components/Admin";
import { Alerts } from "./components/Alerts";
import { Ask } from "./components/Ask";
import { Auth } from "./components/Auth";
import { Chat } from "./components/Chat";
import { Feed } from "./components/Feed";
import { Icon } from "./components/Icon";
import { Leaderboard } from "./components/Leaderboard";
import { NextBall } from "./components/NextBall";
import { Predict } from "./components/Predict";
import { RealMatches } from "./components/RealMatches";
import { RunChart } from "./components/RunChart";
import { Scorecard } from "./components/Scorecard";
import { MiniScore, Scoreboard } from "./components/Scoreboard";
import { Summary } from "./components/Summary";
import { useLiveMatch } from "./useLiveMatch";

const saved = (): Session | null => {
  try { return JSON.parse(localStorage.getItem("session") ?? "null"); } catch { return null; }
};

const TABS = [["live", "Live"], ["card", "Scorecard"], ["play", "Predict"], ["chat", "Chat"], ["ask", "Ask"], ["real", "Real"]] as const;
type Tab = (typeof TABS)[number][0];

export function App() {
  const { balls, card, features, chat, open, next, status, missed, dismissMissed } = useLiveMatch("demo");
  const [session, setSession] = useState<Session | null>(saved);
  // On a wide screen the commentary is always on the left, so start on Predict there.
  const [tab, setTab] = useState<Tab>(() => (window.matchMedia("(min-width: 860px)").matches ? "play" : "live"));
  const latest = balls[0];

  // Once the big scoreboard has scrolled away, the header shows a small one, so the score is never lost.
  const board = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting), { rootMargin: "-90px 0px 0px" });
    watch.observe(board.current!);
    return () => watch.disconnect();
  }, []);

  const sections = useRef<HTMLDivElement>(null);
  function show(id: Tab) {
    setTab(id);
    // Start a new section at its beginning, not at the depth the last one was scrolled to.
    // On a phone, chat always moves up, so that the message box is on the screen.
    const phone = window.matchMedia("(max-width: 859px)").matches;
    if (sections.current!.getBoundingClientRect().top < 0 || (phone && id === "chat")) sections.current!.scrollIntoView();
  }
  function signIn() {
    setTab("play");
    setTimeout(() => {                                       // after the tab is drawn
      document.querySelector("#sign-in")?.scrollIntoView({ block: "center" });
      document.querySelector<HTMLInputElement>("#sign-in input")?.focus({ preventScroll: true });
    });
  }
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

  const tabs = TABS.filter(([id]) => id !== "real" || features.realScores);      // no key, no tab

  return (
    <>
      <a className="skip" href="#match">Skip to the match</a>
      <header className="top">
        <h1><span className="logo" aria-hidden="true" /><span className={scrolled && latest ? "hidden" : ""}>Krikbuzz Live</span></h1>
        {scrolled && latest && <MiniScore b={latest} />}
        <p className="account">
          <span role="status" className={`pill ${status}`}>{status === "live" ? "Live" : status === "offline" ? "Reconnecting…" : "Connecting…"}</span>
          {session
            ? <button className="ghost" onClick={() => login(null)} title={`Signed in as ${session.user.name}`}>Log out</button>
            : <button className="ghost" onClick={signIn}>Sign in</button>}
        </p>
      </header>

      <main id="match">
        <div ref={board} className="band"><Scoreboard balls={balls} card={card} status={status} /></div>
        {session?.user.role === "admin" && <Admin token={session.token} />}
        {missed && <p className="banner" role="status">{missed} <button className="ghost" onClick={dismissMissed}>OK</button></p>}

        <div ref={sections} className={`layout${tab === "live" ? " show-live" : ""}`}>
          <nav className="tabs" role="tablist" aria-label="Match sections" onKeyDown={arrows}>
            {tabs.map(([id, label]) => (
              <button key={id} id={`tab-${id}`} role="tab" aria-selected={tab === id} aria-controls={`panel-${id}`}
                tabIndex={tab === id ? 0 : -1} className={`tab-${id}`} onClick={() => show(id)}><Icon name={id} />{label}</button>
            ))}
          </nav>

          {panel("live", <>
            <section><h2>Ball by ball</h2><Feed balls={balls} /></section>
            <RunChart card={card} />
            <Summary refresh={`${latest?.cycle}-${latest?.innings}-${Boolean(ended)}`} />
          </>)}
          <div className="side">
            {panel("card", <Scorecard card={card} />)}
            {panel("play", <>
              <Predict open={open} latest={latest} session={session} refresh={refresh} onSignIn={signIn} />
              {!session && tab !== "ask" && <Auth onLogin={login} />}
              <NextBall next={next} />
              {session && features.alerts && <Alerts session={session} />}
              <Leaderboard refresh={refresh} me={session?.user.id} />
            </>)}
            {panel("chat", <Chat active={tab === "chat"} messages={chat} session={session} onSignIn={signIn} />)}
            {panel("ask", session ? <Ask session={session} /> : tab === "ask" && <Auth onLogin={login} />)}
            {features.realScores && panel("real", <section><h2>Real matches</h2><RealMatches active={tab === "real"} /></section>)}
          </div>
        </div>
      </main>
    </>
  );
}

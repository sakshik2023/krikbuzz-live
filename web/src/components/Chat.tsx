import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, type ChatMessage, type Session } from "../api";

export function Chat({ active, messages, session, onSignIn }: { active: boolean; messages: ChatMessage[]; session: Session | null; onSignIn: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  // Keep the newest message in view, but not when the fan has scrolled up to read.
  useEffect(() => {
    const el = list.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight;
  }, [messages]);
  // The tab was just opened: start at the newest message.
  useEffect(() => { if (active && list.current) list.current.scrollTop = list.current.scrollHeight; }, [active]);

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/matches/demo/chat", { text }, session!.token);
      setText(""); setError("");
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  }

  return (
    <section aria-labelledby="chat-title">
      <h2 id="chat-title">Fan chat</h2>
      <ul className="chat" ref={list} aria-live="polite" tabIndex={0} aria-label="Messages">
        {messages.length === 0 && <li>No messages yet. Say hello.</li>}
        {messages.map((m) => <li key={m.id} className={m.name === session?.user.name ? "me" : ""}><strong>{m.name}</strong> {m.text}</li>)}
      </ul>
      {session ? (
        <form className="inline" onSubmit={send}>
          <label><span className="hidden">Message</span><input placeholder="Say something about the match" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} required /></label>
          <button disabled={busy}>{busy ? "Sending…" : "Send"}</button>
        </form>
      ) : <button onClick={onSignIn}>Sign in to chat</button>}
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}

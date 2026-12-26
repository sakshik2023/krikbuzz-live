import { useState, type FormEvent } from "react";
import { api, type ChatMessage, type Session } from "../api";

export function Chat({ messages, session, onSignIn }: { messages: ChatMessage[]; session: Session | null; onSignIn: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  async function send(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/api/matches/demo/chat", { text }, session!.token);
      setText(""); setError("");
    } catch (err) { setError((err as Error).message); }
  }

  return (
    <section aria-labelledby="chat-title">
      <h2 id="chat-title">Fan chat</h2>
      <ul className="chat" aria-live="polite">
        {messages.length === 0 && <li>No messages yet.</li>}
        {messages.map((m) => <li key={m.id}><strong>{m.name}:</strong> {m.text}</li>)}
      </ul>
      {session ? (
        <form onSubmit={send}>
          <label>Message <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} required /></label>
          <button>Send</button>
        </form>
      ) : <button onClick={onSignIn}>Sign in to chat</button>}
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}

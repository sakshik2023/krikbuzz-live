import { useState, type FormEvent } from "react";
import { api, type Session } from "../api";
import { Icon } from "./Icon";

type Item = { question: string; answer: string; proof?: number[]; failed?: boolean };
const IDEAS = ["Who is the top scorer?", "Who is batting now?", "Who is winning?", "What happened in the last over?", "Who hit the most sixes?", "What happens next ball?"];

export function Ask({ session }: { session: Session }) {
  const [question, setQuestion] = useState("");
  const [items, setItems] = useState<Item[]>([]);              // newest first
  const [busy, setBusy] = useState(false);
  const [micError, setMicError] = useState("");

  async function send(text: string) {
    if (busy || !text.trim()) return;
    setBusy(true);
    let item: Item;
    try { item = { question: text, ...(await api<{ answer: string; proof: number[] }>("/api/matches/demo/ask", { question: text }, session.token)) }; }
    catch (err) { item = { question: text, answer: (err as Error).message, failed: true }; }
    setItems((list) => [item, ...list].slice(0, 8));
    setQuestion("");
    setBusy(false);
  }

  // Voice input uses the browser's own speech recognition (Chrome and Edge). No key needed.
  const Speech = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  const [listening, setListening] = useState(false);
  function speak() {
    const mic = new Speech();
    mic.lang = "en-IN";
    mic.onresult = (e: any) => send(e.results[0][0].transcript);
    mic.onerror = () => setMicError("Could not hear you. Allow the microphone, or type the question.");
    mic.onend = () => setListening(false);
    setMicError(""); setListening(true);
    mic.start();
  }

  return (
    <section aria-labelledby="ask-title">
      <h2 id="ask-title">Ask the match</h2>
      <p className="quiet">Every number is counted from the saved balls. If the data cannot answer, it says so.</p>
      <form className="inline" onSubmit={(e: FormEvent) => { e.preventDefault(); send(question); }}>
        <label><span className="hidden">Question</span><input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} required
          placeholder="How many runs in over 3?" /></label>
          <button disabled={busy}>{busy ? "Checking…" : "Ask"}</button>
          {Speech && <button type="button" className={`plain mic${listening ? " on" : ""}`} onClick={speak} disabled={listening || busy}
          aria-label={listening ? "Listening" : "Speak your question"}><Icon name="mic" /></button>}
      </form>
      {micError && <p role="alert" className="error">{micError}</p>}
      <div className="suggest">
        {IDEAS.map((q) => <button key={q} type="button" disabled={busy} onClick={() => send(q)}>{q}</button>)}
      </div>
      <ul className="answers" aria-live="polite">
        {items.map((x, i) => (
          <li key={items.length - i}>
            <p className="quiet">{x.question}</p>
            <p className={x.failed ? "error" : "answer"}>{x.answer}</p>
            {!!x.proof?.length && <p className="quiet">{x.proof.length === 12 ? "Latest balls used" : "Balls used"}: #{x.proof.join(", #")}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

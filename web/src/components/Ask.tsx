import { useState, type FormEvent } from "react";
import { api, type Session } from "../api";

export function Ask({ session }: { session: Session }) {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<{ answer: string; proof?: number[] } | null>(null);
  const [busy, setBusy] = useState(false);

  // Voice input uses the browser's own speech recognition (Chrome and Edge). No key needed.
  const Speech = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  const [listening, setListening] = useState(false);
  function speak() {
    const mic = new Speech();
    mic.lang = "en-IN";
    mic.onresult = (e: any) => setQuestion(e.results[0][0].transcript);
    mic.onerror = () => setResult({ answer: "Could not hear you. Allow the microphone, or type the question." });
    mic.onend = () => setListening(false);
    setListening(true);
    mic.start();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { setResult(await api("/api/matches/demo/ask", { question }, session.token)); }
    catch (err) { setResult({ answer: (err as Error).message }); }
    setBusy(false);
  }

  return (
    <section aria-labelledby="ask-title">
      <h2 id="ask-title">Ask the match</h2>
      <form onSubmit={submit}>
        <label>Question <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} required
          placeholder="Who is the top scorer?" /></label>
        {Speech && <button type="button" onClick={speak} disabled={listening}>{listening ? "Listening…" : "Speak your question"}</button>}
        <button disabled={busy}>{busy ? "Checking…" : "Ask"}</button>
      </form>
      <div className="suggest">
        {["What is the score?", "Who is the top scorer?", "What happened in the last over?", "What happens next ball?"].map((q) => (
          <button key={q} type="button" onClick={() => setQuestion(q)}>{q}</button>
        ))}
      </div>
      <div role="status">
        {result && <p>{result.answer}</p>}
        {!!result?.proof?.length && <p className="quiet">Proof: ball numbers {result.proof.join(", ")}</p>}
      </div>
    </section>
  );
}

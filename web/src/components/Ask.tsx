import { useState, type FormEvent } from "react";
import { api, type Session } from "../api";

export function Ask({ session }: { session: Session }) {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<{ answer: string; proof?: number[] } | null>(null);
  const [busy, setBusy] = useState(false);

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

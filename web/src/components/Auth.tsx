import { useState, type FormEvent } from "react";
import { api, type Session } from "../api";

export function Auth({ onLogin }: { onLogin: (s: Session) => void }) {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      onLogin(await api<Session>(`/api/auth/${signup ? "signup" : "login"}`, Object.fromEntries(new FormData(e.currentTarget))));
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  }

  return (
    <section id="sign-in" aria-labelledby="auth-title">
      <h2 id="auth-title">{signup ? "Create account" : "Log in to guess, chat and ask"}</h2>
      <form onSubmit={submit}>
        {signup && <label>Name <input name="name" required maxLength={40} /></label>}
        <label>Email <input name="email" type="email" required autoComplete="email" /></label>
        <label>Password <input name="password" type="password" minLength={6} required autoComplete={signup ? "new-password" : "current-password"} /></label>
        <button disabled={busy}>{busy ? "Please wait…" : signup ? "Sign up" : "Log in"}</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="link" onClick={() => setSignup(!signup)}>
        {signup ? "I already have an account" : "New here? Create an account"}
      </button>
    </section>
  );
}

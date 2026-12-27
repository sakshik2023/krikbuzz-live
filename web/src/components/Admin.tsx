import { useEffect, useState } from "react";
import { api } from "../api";

// Only shown to the admin. The server checks the role again on every request.
export function Admin({ token }: { token: string }) {
  const [pitch, setPitch] = useState("balanced");
  useEffect(() => {
    api<{ matches: { pitch: string }[] }>("/api/matches").then((d) => setPitch(d.matches[0].pitch)).catch(() => {});
  }, []);
  const send = (path: string, body: object) => api(`/api/matches/demo/${path}`, body, token).catch((e) => alert(e.message));

  return (
    <section className="admin" aria-label="Admin">
      <label>Pitch
        <select value={pitch} onChange={(e) => { setPitch(e.target.value); send("pitch", { pitch: e.target.value }); }}>
          <option value="balanced">Balanced</option>
          <option value="batting">Helps batting</option>
          <option value="bowling">Helps bowling</option>
        </select>
      </label>
      <button onClick={() => send("simulate", {})}>Bowl a ball now</button>
    </section>
  );
}

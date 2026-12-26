import { useState } from "react";
import { api, type Session } from "../api";

// The push service wants the public key as bytes.
const bytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export function Alerts({ session }: { session: Session }) {
  const [message, setMessage] = useState("");

  async function turnOn() {
    try {
      const { key } = await api<{ key: string | null }>("/api/push/key");
      if (!key) return setMessage("Alerts are not switched on for this site yet.");
      if (!("PushManager" in window)) return setMessage("This browser does not support alerts.");
      if ((await Notification.requestPermission()) !== "granted") return setMessage("Alerts are blocked in your browser.");
      const worker = await navigator.serviceWorker.ready;
      const sub = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
      await api("/api/push/subscribe", sub.toJSON(), session.token);
      setMessage("Wicket alerts are on.");
    } catch (err) { setMessage((err as Error).message); }
  }

  return (
    <section>
      <button onClick={turnOn}>Get wicket alerts</button>
      <p role="status">{message}</p>
    </section>
  );
}

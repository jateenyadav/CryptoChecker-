import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client.js";

const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const toKey = (b64) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** Web Push for price alerts. state: unsupported | off (server has no VAPID keys) | ready | subscribed | denied */
export function usePush(enabled) {
  const [state, setState] = useState("checking");
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!enabled) return setState("off");
    if (!supported()) return setState("unsupported");
    if (Notification.permission === "denied") return setState("denied");
    navigator.serviceWorker.getRegistration("/sw.js")
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => setState(sub ? "subscribed" : "ready"))
      .catch(() => setState("ready"));
  }, [enabled]);

  const subscribe = useCallback(async () => {
    setError(null);
    try {
      const { publicKey } = await api("/push/key");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setState(permission === "denied" ? "denied" : "ready");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) }));
      await api("/push/subscribe", { method: "POST", body: sub.toJSON() });
      setState("subscribed");
    } catch (err) {
      setError(err.message || "Could not turn on notifications.");
    }
  }, []);

  const unsubscribe = useCallback(async () => {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await api("/push/unsubscribe", { method: "POST", body: { endpoint: sub.endpoint } }).catch(() => {});
      await sub.unsubscribe();
    }
    setState("ready");
  }, []);

  return { state, error, subscribe, unsubscribe };
}

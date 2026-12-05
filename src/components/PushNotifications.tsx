import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { backendConfigured, supabase } from "@/lib/supabase";

function decodeVapidKey(value: string): ArrayBuffer {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0)).buffer as ArrayBuffer;
}

export function PushNotifications() {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let alive = true;
    navigator.serviceWorker.getRegistration().then(async (registration) => {
      const subscription = await registration?.pushManager.getSubscription();
      if (alive) setEnabled(Boolean(subscription));
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (!backendConfigured || !supabase) throw new Error("Notifications are temporarily unavailable.");
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        throw new Error("This browser does not support push notifications.");
      }
      if (!window.isSecureContext) throw new Error("Notifications require a secure HTTPS connection.");

      const registration = await navigator.serviceWorker.register("/sw.js");
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        const { error } = await supabase.functions.invoke("push-subscriptions", {
          body: { action: "unsubscribe", endpoint: existing.endpoint },
        });
        if (error) throw error;
        await existing.unsubscribe();
        setEnabled(false);
        setMessage("Notifications turned off.");
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Allow notifications in your browser settings to subscribe.");
      const { data: config, error: configError } = await supabase.functions.invoke("push-subscriptions", {
        body: { action: "config" },
      });
      if (configError || !config?.vapidPublicKey) throw new Error("Could not load notification settings.");
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidKey(config.vapidPublicKey),
      });
      const { error } = await supabase.functions.invoke("push-subscriptions", {
        body: {
          action: "subscribe",
          subscription: subscription.toJSON(),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
        },
      });
      if (error) {
        await subscription.unsubscribe();
        throw error;
      }
      setEnabled(true);
      setMessage("You're subscribed. We'll notify you when a new AI tool is verified and published.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update notification settings.");
    } finally {
      setBusy(false);
    }
  };

  return <div className="mt-5 rounded-2xl border border-line bg-white/70 p-4 dark:border-line-dark dark:bg-surface-dark/70">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold">New AI tool alerts</p>
        <p className="mt-1 max-w-md text-xs leading-5 text-slate">Get a notification when a new tool passes verification and is published.</p>
      </div>
      <button type="button" onClick={toggle} disabled={busy} aria-pressed={enabled}
        className="inline-flex shrink-0 items-center gap-2 rounded-full bg-teal px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:cursor-wait disabled:opacity-60">
        {busy ? <Loader2 className="h-4 w-4 animate-spin"/> : enabled ? <BellOff className="h-4 w-4"/> : <Bell className="h-4 w-4"/>}
        {busy ? "Please wait" : enabled ? "Turn off alerts" : "Notify me"}
      </button>
    </div>
    {message && <p role="status" aria-live="polite" className="mt-3 text-xs leading-5 text-slate">{message}</p>}
  </div>;
}

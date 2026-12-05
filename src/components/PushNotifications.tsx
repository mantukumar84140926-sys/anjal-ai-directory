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
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    if (!("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    setPermission(Notification.permission);
    if (!( "serviceWorker" in navigator)) return;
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
        throw new Error("This browser does not support push notifications. Open this site in Chrome.");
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

      const permissionResult = await Notification.requestPermission();
      setPermission(permissionResult);
      if (permissionResult !== "granted") {
        throw new Error(permissionResult === "denied"
          ? "Notifications are blocked. Open Chrome site settings > Notifications and change to Allow."
          : "Choose Allow in the browser permission prompt to subscribe.");
      }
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

  if (enabled) {
    return <div className="fixed bottom-4 left-4 right-4 z-[100] mx-auto max-w-xl rounded-2xl border border-teal/30 bg-white p-4 shadow-2xl dark:bg-surface-dark">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="rounded-xl bg-teal/10 p-2 text-teal"><Bell className="h-5 w-5" /></span>
          <div><p className="text-sm font-bold">New AI tool alerts are on</p><p className="text-xs text-slate">You'll hear when verified tools are published.</p></div>
        </div>
        <button type="button" onClick={toggle} disabled={busy} className="shrink-0 rounded-full border border-line px-3 py-2 text-xs font-semibold dark:border-line-dark">
          {busy ? "Please wait" : "Turn off"}
        </button>
      </div>
      {message && <p role="status" aria-live="polite" className="mt-2 text-xs text-slate">{message}</p>}
    </div>;
  }

  return <div className="fixed bottom-4 left-4 right-4 z-[100] mx-auto max-w-xl rounded-2xl border-2 border-teal/40 bg-white p-4 shadow-2xl dark:border-teal/50 dark:bg-surface-dark sm:p-5">
    <div className="flex items-start gap-3">
      <span className="rounded-xl bg-teal/10 p-2.5 text-teal"><Bell className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-base font-bold">Get new AI tool alerts</p>
        <p className="mt-1 text-xs leading-5 text-slate">Allow notifications and we'll tell you whenever a newly verified AI tool is published. You can turn this off anytime.</p>
      </div>
    </div>
    <button type="button" onClick={toggle} disabled={busy || permission === "unsupported"}
      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal px-4 py-3 text-sm font-bold text-white transition hover:bg-teal-700 disabled:cursor-wait disabled:opacity-60">
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
      {busy ? "Please wait..." : permission === "denied" ? "Enable in browser settings" : "Allow notifications"}
    </button>
    {permission === "denied" && <p className="mt-2 text-xs leading-5 text-amber-700 dark:text-amber-300">Notifications are blocked for this site. Open Chrome site settings, select Notifications, then choose Allow.</p>}
    {permission === "unsupported" && <p className="mt-2 text-xs text-slate">Open this website in Chrome to enable alerts.</p>}
    {message && <p role="status" aria-live="polite" className="mt-3 text-xs leading-5 text-slate">{message}</p>}
  </div>;
}

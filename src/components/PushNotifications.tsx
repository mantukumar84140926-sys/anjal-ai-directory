import { useEffect, useState } from "react";
import { Bell, Loader2 } from "lucide-react";
import { backendConfigured, supabase } from "@/lib/supabase";

function decodeVapidKey(value: string): ArrayBuffer {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0)).buffer as ArrayBuffer;
}

function randomManagementToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function endpointStorageKey(endpoint: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `anjal-push-management:${hex}`;
}

async function readManagementToken(endpoint: string): Promise<string | null> {
  try { return localStorage.getItem(await endpointStorageKey(endpoint)); } catch { return null; }
}

async function saveManagementToken(endpoint: string, token: string): Promise<boolean> {
  try { localStorage.setItem(await endpointStorageKey(endpoint), token); return true; } catch { return false; }
}

async function clearManagementToken(endpoint: string): Promise<void> {
  try { localStorage.removeItem(await endpointStorageKey(endpoint)); } catch { /* browser storage may be disabled */ }
}

export function PushNotifications() {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [needsRecovery, setNeedsRecovery] = useState(false);
  const [message, setMessage] = useState("");
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    let alive = true;
    if (!( "Notification" in window)) {
      setPermission("unsupported");
      setChecking(false);
      return () => { alive = false; };
    }
    setPermission(Notification.permission);
    if (!( "serviceWorker" in navigator) || !backendConfigured || !supabase) {
      setChecking(false);
      return () => { alive = false; };
    }
    navigator.serviceWorker.getRegistration().then(async (registration) => {
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription || !supabase) {
        if (alive) setEnabled(false);
        return;
      }
      const token = await readManagementToken(subscription.endpoint);
      if (!token) {
        if (alive) {
          setEnabled(false);
          setNeedsRecovery(true);
          setMessage("An older or different push subscription is using this browser. You can replace it here; alerts from the other service may stop.");
        }
        return;
      }
      const { data, error } = await supabase.functions.invoke("push-subscriptions", {
        body: { action: "status", endpoint: subscription.endpoint, managementToken: token },
      });
      if (alive) setEnabled(!error && data?.subscribed === true);
    }).catch(() => {
      if (alive) setEnabled(false);
    }).finally(() => {
      if (alive) setChecking(false);
    });
    return () => { alive = false; };
  }, []);

  const recoverSubscription = async () => {
    if (busy || !backendConfigured || !supabase) return;
    setBusy(true); setMessage("");
    try {
      const registration = await navigator.serviceWorker.register("/sw.js");
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        const token = await readManagementToken(existing.endpoint);
        if (token) {
          await supabase.functions.invoke("push-subscriptions", { body: { action: "unsubscribe", endpoint: existing.endpoint, managementToken: token } });
          await clearManagementToken(existing.endpoint);
        }
        if (!(await existing.unsubscribe())) throw new Error("Chrome could not remove the old subscription. Try again.");
      }
      const permissionResult = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      setPermission(permissionResult);
      if (permissionResult !== "granted") throw new Error("Allow notifications in Chrome to finish enabling Anjal AI alerts.");
      const { data: config, error: configError } = await supabase.functions.invoke("push-subscriptions", { body: { action: "config" } });
      if (configError || !config?.vapidPublicKey) throw new Error("Could not load notification settings.");
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeVapidKey(config.vapidPublicKey) });
      const managementToken = randomManagementToken();
      const { error } = await supabase.functions.invoke("push-subscriptions", { body: { action: "subscribe", subscription: subscription.toJSON(), managementToken, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata" } });
      if (error) { await subscription.unsubscribe(); throw error; }
      if (!(await saveManagementToken(subscription.endpoint, managementToken))) {
        await supabase.functions.invoke("push-subscriptions", { body: { action: "unsubscribe", endpoint: subscription.endpoint, managementToken } });
        await subscription.unsubscribe(); throw new Error("Browser storage is disabled. Enable site storage and try again.");
      }
      setNeedsRecovery(false); setEnabled(true); setMessage("Anjal AI alerts are now enabled on this browser.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not replace the old subscription."); }
    finally { setBusy(false); }
  };
  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (!backendConfigured || !supabase) throw new Error("Notifications are temporarily unavailable.");
      if (!( "serviceWorker" in navigator) || !( "PushManager" in window) || !( "Notification" in window)) {
        throw new Error("This browser does not support push notifications. Open this site in Chrome.");
      }
      if (!window.isSecureContext) throw new Error("Notifications require a secure HTTPS connection.");

      const registration = await navigator.serviceWorker.register("/sw.js");
      const existing = await registration.pushManager.getSubscription();
      if (existing) {
        const token = await readManagementToken(existing.endpoint);
        if (!token) {
          setNeedsRecovery(true);
          throw new Error("An older or different push subscription was found. Use the Replace old subscription button below.");
        }
        const { data, error: statusError } = await supabase.functions.invoke("push-subscriptions", {
          body: { action: "status", endpoint: existing.endpoint, managementToken: token },
        });
        if (statusError) throw statusError;
        if (data?.subscribed !== true) {
          // A valid owner token can clear a server-disabled subscription too.
          // If the server row has already expired, local unsubscribe is still safe.
          await supabase.functions.invoke("push-subscriptions", {
            body: { action: "unsubscribe", endpoint: existing.endpoint, managementToken: token },
          });
          await existing.unsubscribe();
          await clearManagementToken(existing.endpoint);
          setEnabled(false);
          setMessage("The inactive notification subscription was cleared. Tap Allow notifications to subscribe again.");
          return;
        }
        const { error } = await supabase.functions.invoke("push-subscriptions", {
          body: { action: "unsubscribe", endpoint: existing.endpoint, managementToken: token },
        });
        if (error) throw error;
        await existing.unsubscribe();
        await clearManagementToken(existing.endpoint);
        setEnabled(false);
        setMessage("Anjal AI notifications turned off.");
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
      const managementToken = randomManagementToken();
      const { error } = await supabase.functions.invoke("push-subscriptions", {
        body: {
          action: "subscribe",
          subscription: subscription.toJSON(),
          managementToken,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
        },
      });
      if (error) {
        await subscription.unsubscribe();
        throw error;
      }
      if (!(await saveManagementToken(subscription.endpoint, managementToken))) {
        await supabase.functions.invoke("push-subscriptions", {
          body: { action: "unsubscribe", endpoint: subscription.endpoint, managementToken },
        });
        await subscription.unsubscribe();
        throw new Error("Browser storage is disabled, so secure notification management could not be saved. Enable site storage and try again.");
      }
      setEnabled(true);
      setMessage("You're subscribed. We'll notify you when a new AI tool is verified and published.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update notification settings.");
    } finally {
      setBusy(false);
    }
  };

  // Once Anjal alerts are active, dismiss the floating prompt entirely.
  if (enabled) return null;

  return <div className="fixed bottom-4 left-4 right-4 z-[100] mx-auto max-w-xl rounded-2xl border-2 border-teal/40 bg-white p-4 shadow-2xl dark:border-teal/50 dark:bg-surface-dark sm:p-5">
    <div className="flex items-start gap-3">
      <span className="rounded-xl bg-teal/10 p-2.5 text-teal"><Bell className="h-6 w-6" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-base font-bold">{enabled ? "AI tool alerts are on" : "Get new AI tool alerts"}</p>
        <p className="mt-1 text-xs leading-5 text-slate">{enabled
          ? "You'll be notified when a newly verified AI tool is published. You can turn alerts off here."
          : "Allow notifications and we'll tell you whenever a newly verified AI tool is published."}</p>
      </div>
    </div>
    {needsRecovery && <button type="button" onClick={recoverSubscription} disabled={busy || checking || permission === "unsupported"} className="mt-4 w-full rounded-xl border border-amber-500 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900 disabled:opacity-60">Replace old subscription and enable Anjal AI</button>}
    <button type="button" onClick={toggle} disabled={busy || checking || permission === "unsupported"}
      className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition disabled:cursor-wait disabled:opacity-60 ${enabled ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-surface-dark dark:text-slate-200" : "bg-teal text-white hover:bg-teal-700"}`}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
      {checking ? "Checking notification status..." : busy ? "Please wait..." : enabled ? "Turn off notifications" : permission === "denied" ? "Enable in browser settings" : "Allow notifications"}
    </button>
    {!enabled && permission === "denied" && <p className="mt-2 text-xs leading-5 text-amber-700 dark:text-amber-300">Notifications are blocked. Open Chrome site settings, select Notifications, then choose Allow.</p>}
    {permission === "unsupported" && <p className="mt-2 text-xs text-slate">Open this website in Chrome to enable alerts.</p>}
    {message && <p role="status" aria-live="polite" className="mt-3 text-xs leading-5 text-slate">{message}</p>}
  </div>;
}

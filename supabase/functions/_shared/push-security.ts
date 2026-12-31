export function isAllowedPushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 2048) return false;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password ||
        (url.port && url.port !== "443") || url.pathname.length < 2) return false;
    const host = url.hostname.toLowerCase();
    return host === "fcm.googleapis.com" ||
      host === "updates.push.services.mozilla.com" ||
      host === "web.push.apple.com" ||
      host.endsWith(".notify.windows.com");
  } catch { return false; }
}

export function trustedClientIp(headers: Headers): string | null {
  // Use only normalized edge-proxy headers. Never trust client-controlled
  // X-Forwarded-For values, whose left-most entry can be spoofed.
  const candidate = headers.get("cf-connecting-ip") || headers.get("x-real-ip") || "";
  const value = candidate.trim();
  if (!value || value.length > 64 || value.includes(",") || /\s/.test(value)) return null;
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(value)) {
    const octets = value.split(".").map(Number);
    return octets.every(part => part >= 0 && part <= 255) ? value : null;
  }
  try {
    const parsed = new URL(`http://[${value}]/`);
    return parsed.hostname ? value.toLowerCase() : null;
  } catch { return null; }
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

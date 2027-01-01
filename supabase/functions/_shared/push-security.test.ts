import { constantTimeEqual, isAllowedPushEndpoint, trustedClientIp } from "./push-security.ts";

Deno.test("accepts supported browser push endpoints", () => {
  for (const endpoint of [
    "https://fcm.googleapis.com/fcm/send/abc123",
    "https://updates.push.services.mozilla.com/wpush/v2/abc123",
    "https://web.push.apple.com/3/device/abc123456789",
    "https://abc.notify.windows.com/w/?token=abc",
  ]) {
    if (!isAllowedPushEndpoint(endpoint)) throw new Error(`Expected allowed endpoint: ${endpoint}`);
  }
});

Deno.test("rejects arbitrary hosts and unsafe URL variants", () => {
  for (const endpoint of [
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com.evil.example/fcm/send/abc",
    "https://user:pass@fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com:8443/fcm/send/abc",
    "https://127.0.0.1/internal",
    "https://evil.notify.windows.com.example/path",
    "not-a-url",
  ]) {
    if (isAllowedPushEndpoint(endpoint)) throw new Error(`Unexpectedly accepted endpoint: ${endpoint}`);
  }
});

Deno.test("uses normalized proxy IP and ignores spoofable forwarded-for", () => {
  const headers = new Headers({ "x-forwarded-for": "203.0.113.99, 10.0.0.1", "x-real-ip": "203.0.113.88" });
  if (trustedClientIp(headers) !== null) throw new Error("Should not trust client-controlled forwarded headers alone");
  headers.set("cf-connecting-ip", "203.0.113.10");
  if (trustedClientIp(headers) !== "203.0.113.10") throw new Error("Failed to read normalized proxy IP");
  headers.set("cf-connecting-ip", "999.1.1.1");
  if (trustedClientIp(headers) !== null) throw new Error("Accepted invalid IPv4 address");
});

Deno.test("compares same-length secrets without early character exit", () => {
  if (!constantTimeEqual("a".repeat(64), "a".repeat(64))) throw new Error("Equal hashes did not match");
  if (constantTimeEqual("a".repeat(64), "b".repeat(64))) throw new Error("Different hashes matched");
  if (constantTimeEqual("short", "longer")) throw new Error("Different-length values matched");
});

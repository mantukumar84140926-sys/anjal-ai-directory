import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ADMIN_EMAIL = "mantukumar84140926@gmail.com";
const ALLOWED_ORIGIN = "https://anjal-ai-directory.vercel.app";
const cors = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const normalizeSiteUrl = (value: string) => value.trim().replace(/\/+$/, "");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return respond({ error: "POST required" }, 405);
  if (req.headers.get("origin") !== ALLOWED_ORIGIN) {
    return respond({ error: "Origin not allowed" }, 403);
  }

  const authorization = req.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return respond({ error: "Sign in is required." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) {
    return respond({ ok: false, stage: "configuration", error: "Supabase Auth validation is not configured." }, 503);
  }

  const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!authResponse.ok) {
    return respond({ error: "Your session could not be validated. Please sign in again." }, 401);
  }
  const authUser = await authResponse.json();
  if (typeof authUser.email !== "string" || !authUser.email.trim()) {
    return respond({ error: "Your session does not include a verified account email." }, 401);
  }
  if (authUser.email.trim().toLowerCase() !== ADMIN_EMAIL) {
    return respond({ error: "This account is not authorized to inspect Search Console properties." }, 403);
  }

  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  const refreshToken = Deno.env.get("GOOGLE_REFRESH_TOKEN");
  const configuredSite = Deno.env.get("GOOGLE_SEARCH_CONSOLE_SITE_URL");

  const missing = [
    !clientId && "GOOGLE_CLIENT_ID",
    !clientSecret && "GOOGLE_CLIENT_SECRET",
    !refreshToken && "GOOGLE_REFRESH_TOKEN",
    !configuredSite && "GOOGLE_SEARCH_CONSOLE_SITE_URL",
  ].filter(Boolean);

  if (missing.length) return respond({ ok: false, stage: "configuration", missing }, 503);

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId!,
        client_secret: clientSecret!,
        refresh_token: refreshToken!,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(12000),
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) {
      return respond({
        ok: false,
        stage: "oauth_token_refresh",
        http_status: tokenResponse.status,
        error: tokenData.error || "token_refresh_failed",
        error_description: tokenData.error_description || "Google did not return an access token",
        hint: "Check that the Client ID, Client Secret and Refresh Token belong to the same OAuth client, and that the token has not been revoked.",
      }, 502);
    }

    const sitesResponse = await fetch("https://www.googleapis.com/webmasters/v3/sites", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      signal: AbortSignal.timeout(12000),
    });
    const sitesData = await sitesResponse.json();
    if (!sitesResponse.ok) {
      return respond({
        ok: false,
        stage: "search_console_sites_list",
        http_status: sitesResponse.status,
        error: sitesData.error?.message || "Search Console API request failed",
        hint: "Confirm the Search Console API is enabled and the configured Google account has access to the verified property.",
      }, 502);
    }

    const sites = (sitesData.siteEntry || []).map((entry: { siteUrl: string; permissionLevel: string }) => ({
      siteUrl: entry.siteUrl,
      permissionLevel: entry.permissionLevel,
    }));
    const normalizedConfigured = normalizeSiteUrl(configuredSite!);
    const matched = sites.find((site: { siteUrl: string }) =>
      normalizeSiteUrl(site.siteUrl) === normalizedConfigured
    );

    return respond({
      ok: true,
      stage: "connected",
      oauth_refresh: "success",
      search_console_api: "success",
      configured_site: configuredSite,
      configured_site_found: Boolean(matched),
      matched_site: matched || null,
      accessible_sites: sites,
      note: matched
        ? "Google OAuth and Search Console access are working for the configured property."
        : "OAuth works, but the configured property did not exactly match an accessible Search Console property. Use the exact siteUrl returned in accessible_sites.",
    });
  } catch (error) {
    return respond({
      ok: false,
      stage: "network_or_runtime",
      error: error instanceof Error ? error.message : String(error),
    }, 500);
  }
});

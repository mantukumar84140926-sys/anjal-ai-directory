import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};

function respond(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") return respond(405, { error: "Method not allowed." });

  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return respond(401, { error: "Sign in is required." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const adminEmails = ["mantukumar84140926@gmail.com"];
  if (!supabaseUrl || !serviceKey) return respond(503, { error: "Moderation service is not configured." });

  // Validate the caller's bearer token with Supabase Auth using the server-only key.
  // Never trust an email or role supplied by the browser.
  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await adminClient.auth.getUser(token);
  if (authError || !authData.user?.email) {
    console.error("Admin moderation authentication failed", authError?.message || "No user email");
    return respond(401, { error: "Your session could not be validated. Please sign in again." });
  }

  const email = authData.user.email.trim().toLowerCase();
  if (!adminEmails.includes(email)) return respond(403, { error: "This account is not authorized to moderate reviews." });

  if (req.method === "GET") {
    const { data, error } = await adminClient.from("tool_reviews")
      .select("id,tool_slug,display_name,rating,review_text,created_at")
      .eq("status", "pending").order("created_at", { ascending: true }).limit(100);
    if (error) {
      console.error("Admin moderation queue query failed", error.message);
      return respond(500, { error: "Pending reviews could not be loaded." });
    }
    return respond(200, { reviews: data || [] });
  }

  let payload: { id?: unknown; action?: unknown };
  try {
    payload = await req.json();
  } catch {
    return respond(400, { error: "A valid JSON body is required." });
  }
  const id = typeof payload.id === "string" ? payload.id : "";
  const action = payload.action;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return respond(400, { error: "A valid review ID is required." });
  }
  if (action !== "approve" && action !== "reject") return respond(400, { error: "Action must be approve or reject." });

  const { data, error } = await adminClient.from("tool_reviews")
    .update({ status: action === "approve" ? "approved" : "rejected" })
    .eq("id", id).eq("status", "pending")
    .select("id,status").maybeSingle();
  if (error) {
    console.error("Admin moderation update failed", error.message);
    return respond(500, { error: "The review status could not be updated." });
  }
  if (!data) return respond(409, { error: "This review is no longer pending. Refresh the queue." });
  return respond(200, { review: data });
});
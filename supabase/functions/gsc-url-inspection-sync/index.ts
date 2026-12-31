import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { constantTimeEqual } from "../_shared/push-security.ts";

const SITE = "https://anjal-ai-directory.vercel.app/";
const ORIGIN = "https://anjal-ai-directory.vercel.app";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-autopilot-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function decodeXml(value: string): string {
  return value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}
function sameSite(value: string): string | null {
  try {
    const u = new URL(value, ORIGIN);
    if (u.protocol !== "https:" || u.origin !== ORIGIN || u.username || u.password) return null;
    u.hash = "";
    return u.toString();
  } catch { return null; }
}
async function getSitemapUrls(): Promise<string[]> {
  const robots = await fetch(ORIGIN + "/robots.txt", { signal: AbortSignal.timeout(12000) });
  let sitemap = ORIGIN + "/sitemap.xml";
  if (robots.ok) {
    const text = await robots.text();
    const found = text.match(/^\s*Sitemap:\s*(https?:\/\/\S+)/im)?.[1];
    if (found) sitemap = sameSite(found) ?? sitemap;
  }
  const first = await fetch(sitemap, { signal: AbortSignal.timeout(15000) });
  if (!first.ok) throw new Error("Sitemap fetch failed: " + first.status);
  const firstXml = await first.text();
  const docs = [firstXml];
  if (/<sitemapindex\b/i.test(firstXml)) {
    const children = [...firstXml.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)]
      .map(m => sameSite(decodeXml(m[1].trim()))).filter((x): x is string => Boolean(x)).slice(0, 10);
    for (const child of children) {
      const response = await fetch(child, { signal: AbortSignal.timeout(15000) });
      if (response.ok) docs.push(await response.text());
    }
  }
  const urls = new Set<string>();
  for (const doc of docs) {
    for (const match of doc.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)) {
      const url = sameSite(decodeXml(match[1].trim()));
      if (url) urls.add(url);
      if (urls.size >= 50000) break;
    }
  }
  return [...urls];
}
async function mapLimit<T,R>(items:T[], limit:number, fn:(item:T)=>Promise<R>):Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({length:Math.min(limit,items.length)}, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i]);
    }
  }));
  return results;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ ok:false, error:"POST required" },405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  const refreshToken = Deno.env.get("GOOGLE_REFRESH_TOKEN");
  if (!supabaseUrl || !serviceKey || !clientId || !clientSecret || !refreshToken) {
    return reply({ok:false,stage:"configuration",error:"Required server secrets are missing"},503);
  }

  const supplied = req.headers.get("x-autopilot-secret") || "";
  if (!supplied) return reply({ok:false,stage:"authentication",error:"Unauthorized"},401);
  const configRes = await fetch(supabaseUrl + "/rest/v1/ai_tool_autopilot_config?id=eq.1&select=secret_hash", {
    headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey}
  });
  if (!configRes.ok) return reply({ok:false,stage:"authentication",error:"Auth configuration unavailable"},503);
  const configRows = await configRes.json();
  const expectedHash = Array.isArray(configRows) ? configRows[0]?.secret_hash : null;
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(supplied));
  const suppliedHash = Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  if (!expectedHash || !constantTimeEqual(suppliedHash, expectedHash)) return reply({ok:false,stage:"authentication",error:"Unauthorized"},401);

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token",{
      method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},
      body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,refresh_token:refreshToken,grant_type:"refresh_token"})
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return reply({ok:false,stage:"oauth_refresh",http_status:tokenRes.status,error:tokenData.error || "Token refresh failed"},502);
    }

    const urls = await getSitemapUrls();
    if (!urls.length) return reply({ok:false,stage:"sitemap",error:"No same-origin sitemap URLs found"},502);

    const cursorRes = await fetch(supabaseUrl + "/rest/v1/gsc_url_inspection_cursor?id=eq.1&select=next_offset",{
      headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey}
    });
    const cursorRows = await cursorRes.json();
    const offset = (Number(cursorRows?.[0]?.next_offset || 0) % urls.length);
    const selected = urls.slice(offset,offset+80).concat(urls.slice(0,Math.max(0,offset+80-urls.length)));

    const results = await mapLimit(selected,4,async (url) => {
      const response = await fetch("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",{
        method:"POST",
        headers:{Authorization:"Bearer "+tokenData.access_token,"Content-Type":"application/json"},
        body:JSON.stringify({inspectionUrl:url,siteUrl:SITE,languageCode:"en-US"}),
        signal:AbortSignal.timeout(20000)
      });
      const body = await response.json();
      if (!response.ok) return {url,ok:false,status:response.status,error:body.error?.message || "URL inspection failed"};
      const result = body.inspectionResult || {};
      const index = result.indexStatusResult || {};
      return {url,ok:true,row:{
        url,
        verdict:index.verdict ?? null,
        coverage_state:index.coverageState ?? null,
        indexing_state:index.indexingState ?? null,
        robots_txt_state:index.robotsTxtState ?? null,
        page_fetch_state:index.pageFetchState ?? null,
        google_canonical:index.googleCanonical ?? null,
        user_canonical:index.userCanonical ?? null,
        last_crawl_time:index.lastCrawlTime ?? null,
        sitemap:index.sitemap ?? [],
        referring_urls:index.referringUrls ?? [],
        inspected_at:new Date().toISOString(),
        raw_result:result
      }};
    });

    const good = results.filter(x=>x.ok).map(x=>x.row);
    let saved = 0;
    for(let i=0;i<good.length;i+=100){
      const response = await fetch(supabaseUrl+"/rest/v1/gsc_url_inspection_status?on_conflict=url",{
        method:"POST",
        headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json",
          Prefer:"resolution=merge-duplicates,return=minimal"},
        body:JSON.stringify(good.slice(i,i+100))
      });
      if(!response.ok) return reply({ok:false,stage:"database_upsert",http_status:response.status,rows_inspected:good.length,rows_saved:saved},502);
      saved += Math.min(100,good.length-i);
    }

    const nextOffset = (offset + selected.length) % urls.length;
    await fetch(supabaseUrl+"/rest/v1/gsc_url_inspection_cursor?id=eq.1",{
      method:"PATCH",
      headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json",Prefer:"return=minimal"},
      body:JSON.stringify({next_offset:nextOffset,updated_at:new Date().toISOString()})
    });

    const failed = results.filter(x=>!x.ok);
    return reply({ok:failed.length===0,stage:"completed",property:SITE,total_sitemap_urls:urls.length,
      inspected:good.length,saved,failed:failed.length,next_offset:nextOffset,
      errors:failed.slice(0,5).map(x=>({url:x.url,status:x.status,error:x.error})),
      note:"Read-only Google URL Inspection. This checks index state; it does not force indexing."});
  } catch(error) {
    return reply({ok:false,stage:"unexpected_error",error:String(error).slice(0,400)},500);
  }
});
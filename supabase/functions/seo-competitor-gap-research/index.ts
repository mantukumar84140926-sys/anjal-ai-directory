import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { constantTimeEqual } from "../_shared/push-security.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-autopilot-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});
const USER_AGENT = "AnjalSEOResearchBot/1.0 (+https://anjal-ai-directory.vercel.app/)";

function strip(value: string): string {
  return value.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim();
}
function tag(html: string, pattern: RegExp): string {
  return strip(html.match(pattern)?.[1] || "");
}
function terms(value: string): string[] {
  const stop = new Set(["the","and","for","with","from","that","this","your","you","are","can","how","what","into","about","tool","tools","ai","best","use","using","online","free","official"]);
  return [...new Set(value.toLowerCase().replace(/[^a-z0-9\s-]/g," ").split(/\s+/).filter(w=>w.length>2&&!stop.has(w)))].slice(0,40);
}
async function fetchText(url: string, maxBytes = 1_500_000): Promise<{ok:boolean;status:number;text:string}> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, "Accept": "text/html,application/xml,text/xml,*/*" },
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return {ok:false,status:response.status,text:""};
    const text = (await response.text()).slice(0,maxBytes);
    return {ok:true,status:response.status,text};
  } catch { return {ok:false,status:0,text:""}; }
}
function isDisallowed(robots: string, path: string): boolean {
  let applies = false;
  for (const line of robots.split(/\r?\n/)) {
    const [rawKey,...rest] = line.split(":");
    const key = (rawKey||"").trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") applies = value === "*" || value.toLowerCase() === "anjalseoresearchbot";
    if (key === "disallow" && applies && value && path.startsWith(value)) return true;
  }
  return false;
}
function sitemapLocations(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)].map(m=>m[1].trim()).filter(Boolean);
}
function parsePage(url: string, html: string, domain: string) {
  const title = tag(html, /<title[^>]*>([\s\S]*?)<\/title>/i).slice(0,300);
  const description = tag(html, /<meta\b(?=[^>]*\bname=["']description["'])(?=[^>]*\bcontent=["']([^"']*)["'])[^>]*>/i).slice(0,500);
  const h1 = tag(html, /<h1\b[^>]*>([\s\S]*?)<\/h1>/i).slice(0,300);
  const headings = [...html.matchAll(/<h[2-3]\b[^>]*>([\s\S]*?)<\/h[2-3]>/gi)].map(m=>strip(m[1])).filter(Boolean).slice(0,12);
  return { domain, page_url:url, title, description, h1, headings, topic_terms:terms([title,description,h1,...headings].join(" ")) };
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok",{headers:cors});
  if (req.method !== "POST") return json({error:"POST required"},405);
  const supplied = req.headers.get("x-autopilot-secret");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supplied || !supabaseUrl || !serviceKey) return json({error:"Unauthorized"},401);
  const supabase = createClient(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:cfg,error:cfgErr} = await supabase.from("ai_tool_autopilot_config").select("secret_hash").eq("id",1).maybeSingle();
  if (cfgErr || !cfg?.secret_hash) return json({error:"Auth configuration unavailable"},503);
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(supplied));
  const hash = Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  if (!constantTimeEqual(hash, cfg.secret_hash)) return json({error:"Unauthorized"},401);

  const {data:sources,error:sourcesErr} = await supabase.from("seo_competitor_sources")
    .select("id,domain,sitemap_url").eq("active",true);
  if (sourcesErr) return json({error:sourcesErr.message},500);
  const summary: Record<string,unknown>[] = [];
  for (const source of (sources||[])) {
    const domain = String(source.domain);
    try {
      const origin = "https://" + domain;
      const robotsResult = await fetchText(origin + "/robots.txt",200000);
      const robots = robotsResult.ok ? robotsResult.text : "";
      const sitemap = String(source.sitemap_url || origin + "/sitemap.xml");
      const sitemapResult = await fetchText(sitemap,2_000_000);
      if (!sitemapResult.ok) throw new Error("Sitemap HTTP " + sitemapResult.status);
      let urls = sitemapLocations(sitemapResult.text);
      if (/<sitemapindex\b/i.test(sitemapResult.text)) {
        const childMaps = urls.slice(0,5);
        urls = [];
        for (const child of childMaps) {
          const childResult = await fetchText(child,1_000_000);
          if (childResult.ok) urls.push(...sitemapLocations(childResult.text));
        }
      }
      const safeUrls = [...new Set(urls)].filter(raw=>{
        try {
          const u=new URL(raw);
          return u.protocol==="https:" && u.hostname.replace(/^www\./,"")===domain.replace(/^www\./,"") &&
            !isDisallowed(robots,u.pathname) && !/\.(xml|jpg|jpeg|png|gif|svg|pdf|zip)$/i.test(u.pathname);
        } catch { return false; }
      }).slice(0,20);
      let saved=0;
      for (let i=0;i<safeUrls.length;i+=3) {
        const batch=safeUrls.slice(i,i+3);
        const pages=await Promise.all(batch.map(async url=>{
          const response=await fetchText(url,500000);
          if (!response.ok || !/<html\b/i.test(response.text)) return null;
          return parsePage(url,response.text,domain);
        }));
        const rows=pages.filter((row): row is NonNullable<typeof row> => row !== null);
        if (rows.length) {
          const {error}=await supabase.from("seo_competitor_pages").upsert(rows,{onConflict:"page_url"});
          if (error) throw new Error("Page snapshot save failed: "+error.message);
          saved+=rows.length;
        }
      }
      await supabase.from("seo_competitor_sources").update({last_crawled_at:new Date().toISOString(),last_error:null}).eq("id",source.id);
      summary.push({domain,urls_considered:safeUrls.length,pages_saved:saved});
    } catch(error) {
      const message=String(error).slice(0,500);
      await supabase.from("seo_competitor_sources").update({last_crawled_at:new Date().toISOString(),last_error:message}).eq("id",source.id);
      summary.push({domain,error:message});
    }
  }

  const {data:queries,error:qErr}=await supabase.from("gsc_search_analytics_daily")
    .select("page_url,search_query,impressions,clicks,position")
    .gte("data_date",new Date(Date.now()-30*86400000).toISOString().slice(0,10))
    .limit(3000);
  if (qErr) return json({error:qErr.message,competitors:summary},500);
  const grouped=new Map<string,{page_url:string;query:string;impressions:number;clicks:number;position:number;count:number}>();
  for (const row of (queries||[])) {
    const key=String(row.page_url)+"|"+String(row.search_query||"");
    const current=grouped.get(key)||{page_url:String(row.page_url),query:String(row.search_query||""),impressions:0,clicks:0,position:0,count:0};
    current.impressions+=Number(row.impressions||0); current.clicks+=Number(row.clicks||0);
    current.position+=Number(row.position||0); current.count++; grouped.set(key,current);
  }
  const {data:competitorPages}=await supabase.from("seo_competitor_pages").select("domain,page_url,title,description,h1,topic_terms").limit(1500);
  let recommendations=0;
  for (const item of grouped.values()) {
    if (item.impressions<3 || item.clicks>0 || !item.query.trim()) continue;
    const qTerms=terms(item.query);
    if (!qTerms.length) continue;
    const ownUrl= new URL(item.page_url);
    const ownPage=await fetchText(item.page_url,400000);
    const ownTitle=ownPage.ok?tag(ownPage.text,/<title[^>]*>([\s\S]*?)<\/title>/i):"";
    const ownTerms=terms(ownTitle+" "+item.query);
    const matches=(competitorPages||[]).map(page=>{
      const pageTerms=Array.isArray(page.topic_terms)?page.topic_terms:[];
      const overlap=qTerms.filter(term=>pageTerms.includes(term)).length/Math.max(1,qTerms.length);
      return {...page,overlap};
    }).filter(page=>page.domain && page.overlap>=0.5).sort((a,b)=>b.overlap-a.overlap).slice(0,3);
    if (!matches.length) continue;
    const competitorTerms=[...new Set(matches.flatMap(m=>Array.isArray(m.topic_terms)?m.topic_terms:[]))];
    const missingTerms=competitorTerms.filter(term=>!ownTerms.includes(term)).slice(0,8);
    if (!missingTerms.length) continue;
    const evidence={impressions:item.impressions,clicks:item.clicks,average_position:Number((item.position/Math.max(1,item.count)).toFixed(2)),competitors:matches.map(m=>({domain:m.domain,url:m.page_url,title:m.title,overlap:m.overlap})),missing_topic_terms:missingTerms};
    const fingerprint="competitor-gap:"+item.page_url+":"+item.query.toLowerCase();
    const {error}=await supabase.from("seo_autopilot_recommendations").upsert({
      fingerprint,target_url:item.page_url,search_query:item.query,recommendation_type:"competitor_keyword_gap",
      priority:item.impressions>=10?2:3,status:"pending",
      recommendation:"Compare the page with relevant competitor coverage. Add only accurate, useful sections that address these missing subtopics: "+missingTerms.join(", ")+". Do not copy competitor wording.",
      evidence
    },{onConflict:"fingerprint",ignoreDuplicates:true});
    if (!error) recommendations++;
  }
  return json({ok:true,competitors:summary,gsc_query_page_pairs:grouped.size,competitor_gap_recommendations:recommendations,note:"Public sitemap and page metadata research only; respects published robots.txt disallow rules, rate-limits page fetches, and never copies competitor text."});
});
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-autopilot-secret","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const ORIGIN = "https://anjal-ai-directory.vercel.app";
const OWNER = "mantukumar84140926-sys";
const REPO = "anjal-ai-directory";
const FILE_PATH = "src/data/seoOverrides.json";
const stopWords = new Set(["the","and","for","with","from","that","this","your","you","are","can","how","what","into","about","tool","tools","ai","best","use","using","online","free","anjal","assistant"]);

function decodeHtml(value:string) {
  return value.replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").trim();
}
function readAttr(tag:string,name:string) {
  const attrs = tag.matchAll(/([a-zA-Z:-]+)="([^"]*)"/g);
  for (const match of attrs) if (match[1].toLowerCase()===name.toLowerCase()) return decodeHtml(match[2]);
  return "";
}
function words(value:string) {
  return [...new Set(value.toLowerCase().replace(/[^a-z0-9\s-]/g," ").split(/\s+/).filter(x=>x.length>2&&!stopWords.has(x)))];
}
function routeOf(rawUrl:string) {
  const u = new URL(rawUrl);
  if (u.origin !== ORIGIN || u.search || u.hash) return null;
  const route = u.pathname.replace(/\/+$/,"") || "/";
  if (route !== "/" && !/^\/(tool|prompt|category)\/[a-z0-9-]+$/.test(route)) return null;
  return route;
}
function queryIsRelevant(query:string,route:string,title:string,impressions:number) {
  const q = query.trim();
  if (impressions < 10 || q.length < 4 || q.length > 60 || !/^[a-z0-9][a-z0-9 -]*$/i.test(q)) return false;
  const qWords = words(q);
  if (!qWords.length || qWords.length > 8) return false;
  const routeWords = words(route.replace(/\//g," "));
  const titleWords = words(title);
  if (route === "/" && qWords.length < 2) return false;
  return qWords.some(word=>routeWords.includes(word)||titleWords.includes(word));
}
function decodeBase64(value:string) {
  const binary = atob(value.replace(/\s/g,""));
  return new TextDecoder().decode(Uint8Array.from(binary,c=>c.charCodeAt(0)));
}
function encodeBase64(value:string) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
  if(req.method!=="POST") return json({ok:false,error:"POST required"},405);
  const supplied = req.headers.get("x-autopilot-secret") || "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const githubToken = Deno.env.get("GITHUB_TOKEN");
  if(!supplied || !supabaseUrl || !serviceKey) return json({ok:false,stage:"auth_configuration",error:"Autopilot authentication is not configured."},503);
  if(!githubToken) return json({ok:false,stage:"github_configuration",error:"GITHUB_TOKEN is not configured in Supabase secrets."},503);

  const db = createClient(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:cfg,error:cfgErr} = await db.from("ai_tool_autopilot_config").select("secret_hash").eq("id",1).maybeSingle();
  if(cfgErr || !cfg?.secret_hash) return json({ok:false,stage:"auth_configuration",error:"Autopilot authentication record is unavailable."},503);
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(supplied));
  const suppliedHash = Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  if(suppliedHash !== cfg.secret_hash) return json({ok:false,stage:"authorization",error:"Unauthorized."},401);

  const github = async(path:string,init:RequestInit={})=>{
    const response = await fetch("https://api.github.com"+path,{
      ...init,
      headers:{"Authorization":"Bearer "+githubToken,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json",...(init.headers||{})},
      signal:AbortSignal.timeout(20000)
    });
    const raw = await response.text();
    let data:any = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }
    if(!response.ok) throw new Error("GitHub API HTTP "+response.status+" for "+path);
    return data;
  };

  const openPRs = await github("/repos/"+OWNER+"/"+REPO+"/pulls?state=open&per_page=100");
  if(Array.isArray(openPRs) && openPRs.some((p:any)=>String(p.title||"").startsWith("SEO Autopilot Release:"))) {
    return json({ok:true,stage:"waiting_for_existing_pr",production_changed:false});
  }

  const {data:proposals,error:proposalErr} = await db.from("seo_content_change_proposals")
    .select("id,target_url,change_type,current_value,proposed_value,evidence,status")
    .eq("status","pending").in("change_type",["title","meta_description"])
    .order("created_at",{ascending:true}).limit(15);
  if(proposalErr) return json({ok:false,stage:"proposal_read",error:proposalErr.message},500);
  if(!proposals?.length) return json({ok:true,stage:"no_pending_proposals",eligible:0,skipped:0});

  const candidates:any[] = [];
  let skipped = 0;
  for(const proposal of proposals as any[]) {
    let route:string|null = null;
    try { route = routeOf(String(proposal.target_url||"")); } catch { route = null; }
    const query = String(proposal.evidence?.query||"");
    const impressions = Number(proposal.evidence?.impressions||0);
    const value = String(proposal.proposed_value||"").trim();
    if(!route || !queryIsRelevant(query,route,String(proposal.current_value||""),impressions)) { skipped++; continue; }
    if(proposal.change_type==="title" && (value.length<20 || value.length>70 || /[<>]/.test(value))) { skipped++; continue; }
    if(proposal.change_type==="meta_description" && (value.length<70 || value.length>200 || /[<>]/.test(value))) { skipped++; continue; }
    if(/https?:|www\.|\.com|\.ai|site:|after:|before:/i.test(value)) { skipped++; continue; }

    let pageResponse:Response;
    try { pageResponse = await fetch(String(proposal.target_url),{headers:{"User-Agent":"AnjalSEOAutopilot/1.0"},signal:AbortSignal.timeout(12000)}); }
    catch { skipped++; continue; }
    if(!pageResponse.ok) { skipped++; continue; }
    const html = (await pageResponse.text()).slice(0,500000);
    const titleTags = html.match(/<title\b[^>]*>[\s\S]*?<\/title>/gi)||[];
    const descTags = html.match(/<meta\b(?=[^>]*\bname=["']description["'])[^>]*>/gi)||[];
    const canonicalTags = html.match(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/gi)||[];
    const robotsTags = html.match(/<meta\b(?=[^>]*\bname=["']robots["'])[^>]*>/gi)||[];
    if(titleTags.length!==1 || descTags.length!==1 || canonicalTags.length!==1 || robotsTags.length>1) { skipped++; continue; }
    const liveTitle = decodeHtml(titleTags[0].replace(/<\/?title[^>]*>/gi,""));
    const liveDescription = readAttr(descTags[0],"content");
    const robots = readAttr(robotsTags[0]||"","content").toLowerCase();
    const canonical = readAttr(canonicalTags[0],"href");
    if(robots.includes("noindex") || !canonical) { skipped++; continue; }
    let canonicalRoute:string|null = null;
    try { canonicalRoute = routeOf(canonical.startsWith("http")?canonical:ORIGIN+canonical); } catch { canonicalRoute = null; }
    if(canonicalRoute!==route) { skipped++; continue; }
    const current = String(proposal.current_value||"").trim();
    const actual = proposal.change_type==="title" ? liveTitle : liveDescription;
    if(!current || current!==actual || !queryIsRelevant(query,route,liveTitle,impressions)) { skipped++; continue; }
    candidates.push({proposal,route,value,liveTitle,liveDescription,query,impressions});
  }

  if(!candidates.length) return json({ok:true,stage:"no_safe_candidates",eligible:0,skipped,proposals_reviewed:proposals.length,production_changed:false,note:"No proposal passed relevance, evidence, live-page, canonical and indexability checks."});

  const grouped = new Map<string,any>();
  for(const c of candidates.sort((a,b)=>b.impressions-a.impressions)) {
    const item = grouped.get(c.route)||{title:c.liveTitle,description:c.liveDescription,ids:[],evidence:[]};
    if(c.proposal.change_type==="title" && item.title===c.liveTitle) item.title=c.value;
    if(c.proposal.change_type==="meta_description" && item.description===c.liveDescription) item.description=c.value;
    item.ids.push(c.proposal.id);
    item.evidence.push({query:c.query,impressions:c.impressions,type:c.proposal.change_type});
    grouped.set(c.route,item);
  }

  const registry = await github("/repos/"+OWNER+"/"+REPO+"/contents/"+FILE_PATH+"?ref=main");
  if(!registry.content || !registry.sha) return json({ok:false,stage:"override_registry",error:"SEO metadata registry is not available on main. Merge the metadata foundation first."},409);
  let oldOverrides:any;
  try { oldOverrides = JSON.parse(decodeBase64(registry.content)); } catch { return json({ok:false,stage:"override_registry",error:"SEO metadata registry contains invalid JSON."},500); }
  if(!oldOverrides || typeof oldOverrides!=="object" || Array.isArray(oldOverrides)) return json({ok:false,stage:"override_registry",error:"SEO metadata registry must be an object."},500);

  const nextOverrides = structuredClone(oldOverrides);
  for(const [route,item] of grouped) nextOverrides[route] = {...(nextOverrides[route]||{}),title:item.title,description:item.description};
  const proposalIds = [...new Set(candidates.map(c=>c.proposal.id))];
  const {data:backup,error:backupErr} = await db.from("seo_release_backups").insert({
    status:"prepared",
    snapshot:{file_path:FILE_PATH,previous_overrides:oldOverrides,next_overrides:nextOverrides,proposal_ids:proposalIds,routes:[...grouped.keys()],evidence:[...grouped.values()].flatMap(x=>x.evidence)},
    checks:{proposals_reviewed:proposals.length,eligible:proposalIds.length,skipped,live_page_verified:true,canonical_preserved:true,noindex_excluded:true,production_unchanged:true}
  }).select("id").single();
  if(backupErr || !backup) return json({ok:false,stage:"backup",error:backupErr?.message||"Could not create release backup."},500);

  const branch = "seo-autopilot/release-"+new Date().toISOString().replace(/[-:.TZ]/g,"").slice(0,14);
  try {
    const mainRef = await github("/repos/"+OWNER+"/"+REPO+"/git/ref/heads/main");
    await github("/repos/"+OWNER+"/"+REPO+"/git/refs",{method:"POST",body:JSON.stringify({ref:"refs/heads/"+branch,sha:mainRef.object.sha})});
    const newContent = JSON.stringify(nextOverrides,null,2)+"\n";
    const commit = await github("/repos/"+OWNER+"/"+REPO+"/contents/"+FILE_PATH,{method:"PUT",body:JSON.stringify({message:"SEO Autopilot: prepare evidence-backed metadata updates",content:encodeBase64(newContent),sha:registry.sha,branch})});
    const pr = await github("/repos/"+OWNER+"/"+REPO+"/pulls",{method:"POST",body:JSON.stringify({
      title:"SEO Autopilot Release: "+[...grouped.keys()].join(", ").slice(0,120),
      head:branch,base:"main",
      body:"## Automated SEO metadata release\n\nOnly proposals that passed Search Console relevance, live-page current-value, canonical and indexability checks are included.\n\n- Supabase release backup: "+backup.id+"\n- No canonical, robots, noindex, sitemap, page content, ads, analytics or app behavior changes.\n- Production remains unchanged until CI and preview checks pass."
    })});
    await db.from("seo_release_backups").update({branch_name:branch,commit_sha:commit.commit?.sha||null,snapshot:{file_path:FILE_PATH,previous_overrides:oldOverrides,next_overrides:nextOverrides,proposal_ids:proposalIds,routes:[...grouped.keys()],pr_url:pr.html_url,pr_number:pr.number,evidence:[...grouped.values()].flatMap(x=>x.evidence)}}).eq("id",backup.id);
    await db.from("seo_content_change_proposals").update({status:"approved"}).in("id",proposalIds);
    return json({ok:true,stage:"pull_request_created",pr_url:pr.html_url,pr_number:pr.number,branch,backup_id:backup.id,proposals_included:proposalIds.length,proposals_skipped:skipped,production_changed:false});
  } catch(error) {
    await db.from("seo_release_backups").update({status:"blocked",checks:{failed:true,error:String(error).slice(0,500),production_unchanged:true}}).eq("id",backup.id);
    return json({ok:false,stage:"github_release",backup_id:backup.id,error:String(error).slice(0,500),production_changed:false},502);
  }
});

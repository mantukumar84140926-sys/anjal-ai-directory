import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { constantTimeEqual } from "../_shared/push-security.ts";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-autopilot-secret","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const ORIGIN="https://anjal-ai-directory.vercel.app";
const strip=(s:string)=>s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/\s+/g," ").trim();
const capture=(html:string,re:RegExp)=>strip(html.match(re)?.[1]||"");
const words=(s:string)=>[...new Set(s.toLowerCase().replace(/[^a-z0-9\s-]/g," ").split(/\s+/).filter(x=>x.length>2&&!["the","and","for","with","from","that","this","your","you","are","can","how","what","into","about","tool","tools","ai","best","use","using","online","free","anjal"].includes(x)))];
async function page(url:string){try{const u=new URL(url);if(u.origin!==ORIGIN)return null;const r=await fetch(url,{headers:{"User-Agent":"AnjalSEOAutopilot/1.0"} ,signal:AbortSignal.timeout(10000)});if(!r.ok)return null;const html=(await r.text()).slice(0,500000);return {title:capture(html,/<title[^>]*>([\s\S]*?)<\/title>/i),description:capture(html,/<meta\b(?=[^>]*\bname=["']description["'])(?=[^>]*\bcontent=["']([^"']*)["'])[^>]*>/i),h1:capture(html,/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)};}catch{return null;}}
function clip(s:string,n:number){return s.length<=n?s:s.slice(0,n-1).trimEnd();}
function isRelevantQuery(query:string,url:string,current:{title:string;description:string;h1:string}){
 const q=query.trim();
 if(q.length<4||q.length>60||/[^a-z0-9\s-]/i.test(q)||/\b(site|after|before|inurl|intitle):/i.test(q))return false;
 const terms=words(q);if(terms.length<2||terms.length>8)return false;
 let route="";try{route=new URL(url).pathname.replace(/\//g," ");}catch{return false;}
 const routeTerms=words(route),pageTerms=words(current.title+" "+current.h1);
 const pageVocabulary=new Set([...routeTerms,...pageTerms]);
 const matched=terms.filter(w=>pageVocabulary.has(w)).length;
 if(matched<2||matched/terms.length<0.6)return false;
 const metadataVocabulary=new Set(words(current.title+" "+current.description));
 const metadataCoverage=terms.filter(w=>metadataVocabulary.has(w)).length/terms.length;
 return metadataCoverage<0.75;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"POST required"},405);
 const supplied=req.headers.get("x-autopilot-secret"),url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!supplied||!url||!key)return json({error:"Unauthorized"},401);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:cfg,error:ce}=await db.from("ai_tool_autopilot_config").select("secret_hash").eq("id",1).maybeSingle();
 if(ce||!cfg?.secret_hash)return json({error:"Auth configuration unavailable"},503);
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(supplied));
 const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
 if (!constantTimeEqual(hash, cfg.secret_hash))return json({error:"Unauthorized"},401);
 const since=new Date(Date.now()-28*86400000).toISOString().slice(0,10);
 const {data:rows,error:qe}=await db.from("gsc_search_analytics_daily").select("page_url,search_query,impressions,clicks,position,data_date").gte("data_date",since).limit(5000);
 if(qe)return json({error:qe.message},500);
 const groups=new Map<string,{url:string;query:string;impressions:number;clicks:number;positions:number;days:number}>();
 for(const r of rows||[]){if(!String(r.page_url||"").startsWith(ORIGIN+"/"))continue;const k=String(r.page_url)+"|"+String(r.search_query||"");const x=groups.get(k)||{url:String(r.page_url),query:String(r.search_query||""),impressions:0,clicks:0,positions:0,days:0};x.impressions+=Number(r.impressions||0);x.clicks+=Number(r.clicks||0);x.positions+=Number(r.position||0);x.days++;groups.set(k,x);}
 const pageUrls=[...new Set([...groups.values()].map(x=>x.url))].slice(0,80);
 const pages=new Map<string,{title:string;description:string;h1:string}>();
 for(let i=0;i<pageUrls.length;i+=5){const batch=await Promise.all(pageUrls.slice(i,i+5).map(async u=>({u,p:await page(u)})));for(const x of batch)if(x.p)pages.set(x.u,x.p);}
 let titleProposals=0,descriptionProposals=0,linkProposals=0,rankAlerts=0;
 const byPage=new Map<string,typeof groups extends Map<string,infer V>?V[]:never>();
 for(const x of groups.values()){const list=byPage.get(x.url)||[];list.push(x);byPage.set(x.url,list);}
 for(const [url,items] of byPage){
  const current=pages.get(url);if(!current)continue;
  const sorted=[...items].filter(x=>x.query.trim()).sort((a,b)=>b.impressions-a.impressions);
  const top=sorted.find(x=>x.impressions>=10&&isRelevantQuery(x.query,url,current));if(!top)continue;
  const q=top.query.trim();
  if(q.length>=4&&!current.title.toLowerCase().includes(q.toLowerCase())){
   const base=clip(q.charAt(0).toUpperCase()+q.slice(1)+" | Anjal AI",60);
   if(base.length>=18){const {error}=await db.from("seo_content_change_proposals").upsert({target_url:url,change_type:"title",current_value:current.title,proposed_value:base,rationale:"Uses a real Search Console query with impressions for this page; pending editorial review before release.",evidence:{query:q,impressions:top.impressions,clicks:top.clicks,avg_position:Number((top.positions/Math.max(1,top.days)).toFixed(2))},backup:{title:current.title,description:current.description,h1:current.h1}}, {onConflict:"target_url,change_type,proposed_value",ignoreDuplicates:true});if(!error)titleProposals++;}
  }
  if(q.length>=4&&current.description.length>0&&!current.description.toLowerCase().includes(q.toLowerCase())){
   const isPromptRoute=new URL(url).pathname.startsWith("/prompt/");
   const desc=clip(isPromptRoute
    ? "Explore this "+q+" prompt in Anjal AI's Prompt Finder. Copy the starting point, customize the instructions and adapt it to your task."
    : "Explore "+q+" and review this AI tool's use cases, key features and official website before choosing it.",160);
   if(desc.length>=110){const {error}=await db.from("seo_content_change_proposals").upsert({target_url:url,change_type:"meta_description",current_value:current.description,proposed_value:desc,rationale:"Aligns the snippet with an observed Search Console query; candidate only, not automatically published.",evidence:{query:q,impressions:top.impressions,clicks:top.clicks},backup:{title:current.title,description:current.description,h1:current.h1}}, {onConflict:"target_url,change_type,proposed_value",ignoreDuplicates:true});if(!error)descriptionProposals++;}
  }
 }
 // Build contextual internal-link suggestions from query overlap between existing Anjal pages.
 const pageSummaries=[...byPage.entries()].map(([url,items])=>({url,terms:new Set(items.flatMap(x=>words(x.query))),label:pages.get(url)?.h1||pages.get(url)?.title||url.split("/").pop()||"Related AI tool"})).filter(x=>x.terms.size);
 for(const source of pageSummaries){let made=0;const sourceFamily=new URL(source.url).pathname.split("/")[1];if(sourceFamily!=="tool"&&sourceFamily!=="prompt")continue;const candidates=pageSummaries.filter(t=>t.url!==source.url&&new URL(t.url).pathname.split("/")[1]===sourceFamily).map(target=>{const shared=[...source.terms].filter(w=>target.terms.has(w));return {target,sharedCount:shared.length,score:shared.length/Math.max(1,Math.min(source.terms.size,target.terms.size))};}).filter(x=>x.sharedCount>=2&&x.score>=0.75).sort((a,b)=>b.score-a.score).slice(0,3);
  for(const c of candidates){const anchor=clip(c.target.label,70);if(!anchor||anchor.length<3)continue;const {error}=await db.from("seo_internal_link_proposals").upsert({source_url:source.url,target_url:c.target.url,anchor_text:anchor,rationale:"Pages share Search Console query topics; add a contextual link only where it helps readers navigate to a genuinely related page."},{onConflict:"source_url,target_url,anchor_text",ignoreDuplicates:true});if(!error){linkProposals++;made++;}}
 }
 // Ranking declines are tracked separately; do not rewrite pages based on one noisy data point.
 const recent=new Map<string,{sum:number;n:number}>(),prior=new Map<string,{sum:number;n:number}>();
 const cutoffRecent=new Date(Date.now()-10*86400000).toISOString().slice(0,10);
 const cutoffPrior=new Date(Date.now()-17*86400000).toISOString().slice(0,10);
 const {data:trendRows}=await db.from("gsc_search_analytics_daily").select("page_url,search_query,position,data_date,impressions").gte("data_date",cutoffPrior).lt("data_date",new Date(Date.now()-3*86400000).toISOString().slice(0,10)).limit(5000);
 for(const r of trendRows||[]){const k=String(r.page_url)+"|"+String(r.search_query||"");const target=String(r.data_date)>=cutoffRecent?recent:prior;const v=target.get(k)||{sum:0,n:0};v.sum+=Number(r.position||0);v.n++;target.set(k,v);}
 for(const [k,a] of recent){const b=prior.get(k);if(!b||a.n<2||b.n<2)continue;const delta=a.sum/a.n-b.sum/b.n;if(delta>=3){const [targetUrl,query]=k.split("|");const {error}=await db.from("seo_autopilot_recommendations").upsert({fingerprint:"rank-refresh:"+k,recommendation_type:"ranking_refresh",target_url:targetUrl,search_query:query,priority:2,status:"pending",recommendation:"Ranking trend weakened by at least 3 average positions. Review search intent, freshness, internal links and competing pages before making a content change.",evidence:{recent_avg_position:Number((a.sum/a.n).toFixed(2)),previous_avg_position:Number((b.sum/b.n).toFixed(2)),position_drop:Number(delta.toFixed(2))}},{onConflict:"fingerprint",ignoreDuplicates:true});if(!error)rankAlerts++;}}
 return json({ok:true,pages_reviewed:pages.size,queries_reviewed:groups.size,title_proposals:titleProposals,description_proposals:descriptionProposals,internal_link_proposals:linkProposals,ranking_refresh_alerts:rankAlerts,mode:"proposal-only",note:"No live site files or metadata were changed. Each proposal stores the previous metadata as a backup and must pass editorial/build checks before publishing."});
});
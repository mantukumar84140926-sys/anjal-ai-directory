import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { constantTimeEqual } from "../_shared/push-security.ts";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-autopilot-secret","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({ok:false,error:"POST required"},405);
 const supplied=req.headers.get("x-autopilot-secret"),supabaseUrl=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!supplied||!supabaseUrl||!serviceKey)return json({ok:false,error:"Unauthorized"},401);
 const db=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:cfg,error:cfgErr}=await db.from("ai_tool_autopilot_config").select("secret_hash").eq("id",1).maybeSingle();
 if(cfgErr||!cfg?.secret_hash)return json({ok:false,error:"Auth configuration unavailable"},503);
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(supplied));
 const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
 if (!constantTimeEqual(hash, cfg.secret_hash))return json({ok:false,error:"Unauthorized"},401);
 const site="https://anjal-ai-directory.vercel.app/";
 const sitemap="https://anjal-ai-directory.vercel.app/sitemap.xml";
 const configured=Deno.env.get("GOOGLE_SEARCH_CONSOLE_SITE_URL");
 if(configured!==site)return json({ok:false,stage:"property_guard",error:"Configured Search Console property is not Anjal AI Directory."},400);
 const check=await fetch(sitemap,{headers:{"User-Agent":"AnjalSEOAutopilot/1.0"},signal:AbortSignal.timeout(15000)});
 const xml=check.ok?await check.text():"";
 const urlCount=(xml.match(/<loc>/g)||[]).length;
 if(!check.ok||!/<urlset\b|<sitemapindex\b/i.test(xml)||urlCount<1)return json({ok:false,stage:"sitemap_validation",http_status:check.status,url_count:urlCount,error:"Public sitemap did not pass HTTP/XML validation."},502);
 const clientId=Deno.env.get("GOOGLE_CLIENT_ID"),clientSecret=Deno.env.get("GOOGLE_CLIENT_SECRET"),refreshToken=Deno.env.get("GOOGLE_REFRESH_TOKEN");
 if(!clientId||!clientSecret||!refreshToken)return json({ok:false,stage:"oauth_configuration",error:"Google OAuth secrets are not configured."},503);
 const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,refresh_token:refreshToken,grant_type:"refresh_token"})});
 const tokenData=await tokenResponse.json();
 if(!tokenResponse.ok||!tokenData.access_token)return json({ok:false,stage:"oauth_refresh",http_status:tokenResponse.status,error:tokenData.error||"Token refresh failed"},502);
 const endpoint="https://www.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(site)+"/sitemaps/"+encodeURIComponent(sitemap);
 const submit=await fetch(endpoint,{method:"PUT",headers:{"Authorization":"Bearer "+tokenData.access_token,"Content-Type":"application/json"}});
 const body=await submit.text();
 await db.from("seo_sitemap_submission_log").insert({sitemap_url:sitemap,http_status:submit.status,response_body:body.slice(0,2000),success:submit.ok});
 if(!submit.ok){
  const insufficient=submit.status===403;
  return json({ok:false,stage:"sitemap_submission",http_status:submit.status,error:body.slice(0,1000),reason:insufficient?"Google rejected the sitemap write request; the OAuth grant may lack the webmasters write scope.":"Google sitemap submission failed.",sitemap_url:sitemap,url_count:urlCount,validated:true},502);
 }
 return json({ok:true,stage:"submitted",property:site,sitemap_url:sitemap,url_count:urlCount,http_status:submit.status,submitted_at:new Date().toISOString(),note:"Sitemap submission is a crawl hint, not an indexing guarantee."});
});
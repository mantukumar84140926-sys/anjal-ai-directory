import { useMemo, useState } from "react";
import { ArrowUpRight, Search, ShieldAlert, ShieldCheck, Scale } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useDirectoryTools } from "@/hooks/useDirectoryTools";
import { SEO } from "@/components/SEO";
import type { Tool } from "@/types/tool";

const rubric = [
  {key:"httpsUrl",label:"Official HTTPS URL",weight:20,detail:"The listing uses a secure HTTPS official URL."},
  {key:"homepageReachable",label:"Homepage reachable",weight:25,detail:"The official homepage returned usable page metadata during the automated check."},
  {key:"descriptionQuality",label:"Product description",weight:10,detail:"The official homepage description contains at least 80 characters."},
  {key:"aiRelevance",label:"AI product relevance",weight:25,detail:"The combined page and discovery evidence contains AI and tool-function signals."},
  {key:"productIdentityMatch",label:"Product identity match",weight:10,detail:"The product name matches evidence from its official page or identity URL."},
  {key:"sourceEvidencePresent",label:"Discovery source evidence",weight:10,detail:"The discovery record includes HTTPS source item and feed URLs."},
] as const;
type RubricKey = typeof rubric[number]["key"];
function earned(tool: Tool, key: RubricKey) {
  return tool.verificationEvidence?.scoreBreakdown?.[key] ? rubric.find(item=>item.key===key)?.weight || 0 : 0;
}

export default function TrustScore() {
  const { tools, loading } = useDirectoryTools();
  const [params] = useSearchParams();
  const [query,setQuery]=useState(params.get("q")||"");
  const [filter,setFilter]=useState<"all"|"scored"|"unscored">("all");
  const focusSlug=params.get("tool");
  const visible=useMemo(()=>tools.filter(tool=>{
    const score=typeof tool.verificationEvidence?.qualityScore==="number";
    const matchesFilter=filter==="all"||(filter==="scored"?score:!score);
    const matchesQuery=!query.trim()||[tool.name,tool.description,...tool.categories].join(" ").toLowerCase().includes(query.trim().toLowerCase());
    const matchesFocus=!focusSlug||tool.slug===focusSlug;
    return matchesFilter&&matchesQuery&&matchesFocus;
  }).sort((a,b)=>(b.verificationEvidence?.qualityScore??-1)-(a.verificationEvidence?.qualityScore??-1)||a.name.localeCompare(b.name)),[tools,filter,query,focusSlug]);
  const scored=tools.filter(tool=>typeof tool.verificationEvidence?.qualityScore==="number").length;

  return <main id="main-content" className="mx-auto max-w-7xl px-4 py-10 sm:py-14">
    <SEO title="Trust & Evidence Score — How Anjal Checks AI Tools" description="Understand Anjal AI's transparent automated evidence score, its six weighted checks, and which tool listings have recorded evidence." canonical={window.location.origin+"/trust"}/>
    <div className="max-w-3xl"><div className="inline-flex items-center gap-2 rounded-full border border-teal/20 bg-teal/5 px-3 py-1.5 text-xs font-semibold text-teal"><ShieldCheck className="h-3.5 w-3.5"/> ANJAL EVIDENCE STANDARD</div><h1 className="mt-5 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Trust & Evidence Score</h1><p className="mt-4 text-base leading-7 text-slate">Every score is based on six visible automated checks. See exactly which signals contributed—and where Anjal has no recorded evidence yet.</p></div>
    <section className="mt-8 grid gap-3 sm:grid-cols-3"><div className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><p className="text-xs text-slate">Directory listings</p><p className="mt-2 font-display text-3xl font-semibold tabular-nums">{tools.length.toLocaleString()}</p></div><div className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><p className="text-xs text-slate">Listings with evidence score</p><p className="mt-2 font-display text-3xl font-semibold tabular-nums">{scored.toLocaleString()}</p></div><div className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><p className="text-xs text-slate">Not yet scored</p><p className="mt-2 font-display text-3xl font-semibold tabular-nums">{(tools.length-scored).toLocaleString()}</p></div></section>
    <section className="mt-8 rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><div className="flex flex-col gap-3 sm:flex-row"><label className="flex flex-1 items-center gap-2 rounded-xl border border-line px-3 dark:border-line-dark"><Search className="h-4 w-4 text-slate"/><input aria-label="Search trust score listings" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search tools…" className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"/></label><div className="flex flex-wrap gap-2">{([{id:"all",label:"All"},{id:"scored",label:"Scored"},{id:"unscored",label:"Not scored"}] as const).map(option=><button key={option.id} type="button" onClick={()=>setFilter(option.id)} className={"rounded-xl px-4 py-2.5 text-sm font-semibold "+(filter===option.id?"bg-teal text-white":"border border-line text-slate dark:border-line-dark")}>{option.label}</button>)}</div></div><p className="mt-3 text-xs text-slate">{loading?"Refreshing evidence records…":visible.length.toLocaleString()+" listings shown"}</p></section>
    <section className="mt-5 space-y-4">{visible.slice(0,100).map(tool=>{
      const score=tool.verificationEvidence?.qualityScore;
      const breakdown=tool.verificationEvidence?.scoreBreakdown;
      return <article key={tool.id} className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><h2 className="text-lg font-semibold">{tool.name}</h2><p className="mt-1 text-xs text-slate">{tool.categories[0]||"AI tool"} · {tool.verificationEvidence?.checkedAt?new Date(tool.verificationEvidence.checkedAt).toLocaleDateString():"No automated check recorded"}</p></div><div className="text-right">{typeof score==="number"?<><p className="font-display text-3xl font-semibold tabular-nums">{score}<span className="text-sm text-slate">/100</span></p><span className="text-[11px] font-semibold text-teal">Evidence score</span></>:<span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300"><ShieldAlert className="h-3.5 w-3.5"/> Not scored</span>}</div></div>
        {typeof score==="number"&&breakdown?<><div className="mt-4 h-2 overflow-hidden rounded-full bg-line dark:bg-white/10"><div className="h-full rounded-full bg-teal" style={{width:Math.max(0,Math.min(100,score))+"%"}}/></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{rubric.map(item=>{const passed=Boolean(breakdown[item.key]);return <div key={item.key} className="flex items-start justify-between gap-3 rounded-xl bg-line/40 p-3 dark:bg-white/5"><div className="min-w-0"><p className="text-xs font-semibold">{item.label}</p><p className="mt-1 text-[11px] leading-4 text-slate">{item.detail}</p></div><span className={"shrink-0 text-xs font-bold tabular-nums "+(passed?"text-teal":"text-slate")}>{passed?"+"+item.weight:"0"}</span></div>})}</div></>:<p className="mt-4 rounded-xl bg-line/40 p-3 text-xs leading-5 text-slate dark:bg-white/5">Anjal has not recorded the full automated evidence breakdown for this listing. No score is assigned from incomplete data.</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 dark:border-line-dark"><span className="text-[11px] text-slate">{tool.verificationEvidence?.publishedAutomatically?"Passed the current automated publication threshold":"Automated publication not confirmed"}</span><Link to={"/tool/"+tool.slug} className="inline-flex items-center gap-1 text-sm font-semibold text-teal">Tool profile <ArrowUpRight className="h-4 w-4"/></Link></div>
      </article>;
    })}</section>
    {visible.length===0&&<div className="mt-8 rounded-2xl border border-dashed border-line p-8 text-center text-sm text-slate dark:border-line-dark">No listings match this filter.</div>}
    <section className="mt-10 rounded-2xl border border-line p-5 dark:border-line-dark"><h2 className="flex items-center gap-2 font-semibold"><Scale className="h-4 w-4 text-teal"/> Scoring methodology</h2><p className="mt-2 text-sm leading-6 text-slate">The score is the sum of the following checks, implemented by Anjal's automated verifier:</p><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead><tr className="border-b border-line text-xs text-slate dark:border-line-dark"><th className="py-2 pr-3">Check</th><th className="py-2 pr-3">Points</th><th className="py-2">What is checked</th></tr></thead><tbody>{rubric.map(item=><tr key={item.key} className="border-b border-line/70 dark:border-line-dark"><td className="py-3 pr-3 font-medium">{item.label}</td><td className="py-3 pr-3 tabular-nums">{item.weight}</td><td className="py-3 text-xs leading-5 text-slate">{item.detail}</td></tr>)}</tbody></table></div><p className="mt-4 text-xs leading-5 text-slate">Important: This is an automated evidence-completeness score, not a user rating, product-quality ranking, hands-on benchmark, cybersecurity audit, privacy certification, uptime guarantee or endorsement. The score may be high even when important product details still need human review. Always check the provider's current documentation and terms.</p></section>
  </main>;
}

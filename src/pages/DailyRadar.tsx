import { useMemo, useState } from "react";
import { ArrowUpRight, CalendarDays, Radar, RefreshCw, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { useDirectoryTools } from "@/hooks/useDirectoryTools";
import { SEO } from "@/components/SEO";
import { ToolLogo } from "@/components/ToolLogo";

type WindowFilter = "7" | "30" | "all";

function formatDate(value?: string) {
  if (!value) return "Publication date not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Publication date not recorded" : date.toLocaleDateString(undefined, {year:"numeric",month:"short",day:"numeric"});
}

export default function DailyRadar() {
  const { tools, loading } = useDirectoryTools();
  const [windowFilter, setWindowFilter] = useState<WindowFilter>("7");
  const [visibleCount,setVisibleCount]=useState(60);
  const now = Date.now();
  const publishedTools = useMemo(() => tools.filter(tool => Boolean(tool.publishedAt) && !Number.isNaN(new Date(tool.publishedAt as string).getTime())), [tools]);
  const recent = useMemo(() => publishedTools.filter(tool => {
    if (windowFilter === "all") return true;
    const days = Number(windowFilter);
    const age = now - new Date(tool.publishedAt as string).getTime();
    return age >= 0 && age <= days * 24 * 60 * 60 * 1000;
  }).sort((a,b)=>new Date(b.publishedAt as string).getTime()-new Date(a.publishedAt as string).getTime()), [publishedTools, windowFilter, now]);
  const evidenceCount = recent.filter(tool=>Boolean(tool.verificationEvidence?.checkedAt)).length;

  return <main id="main-content" className="mx-auto max-w-7xl px-4 py-10 sm:py-14">
    <SEO title="Daily AI Radar — Latest AI Tool Discoveries | Anjal AI" description="Track recently published AI tool listings in Anjal AI with publication dates and available verification evidence." canonical={window.location.origin + "/radar"}/>
    <div className="max-w-3xl"><div className="inline-flex items-center gap-2 rounded-full border border-teal/20 bg-teal/5 px-3 py-1.5 text-xs font-semibold text-teal"><Radar className="h-3.5 w-3.5"/> ANJAL DISCOVERY RADAR</div><h1 className="mt-5 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Daily AI Radar</h1><p className="mt-4 text-base leading-7 text-slate">A live view of the newest published AI tool listings available in Anjal's directory data. Publication dates are shown where recorded; this page does not claim a tool is newly launched unless its source confirms that.</p></div>
    <section className="mt-8 grid gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><p className="text-xs text-slate">Listings with publication dates</p><p className="mt-2 font-display text-3xl font-semibold tabular-nums">{publishedTools.length.toLocaleString()}</p></div>
      <div className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><p className="text-xs text-slate">In selected window</p><p className="mt-2 font-display text-3xl font-semibold tabular-nums">{recent.length.toLocaleString()}</p></div>
      <div className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><p className="text-xs text-slate">With recorded evidence checks</p><p className="mt-2 font-display text-3xl font-semibold tabular-nums">{evidenceCount.toLocaleString()}</p></div>
    </section>
    <section className="mt-8 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-semibold">Latest directory additions</h2><p className="mt-1 text-sm text-slate">Sorted by recorded publication date, newest first.</p></div><div className="flex flex-wrap gap-2">{([{value:"7",label:"7 days"},{value:"30",label:"30 days"},{value:"all",label:"All dates"}] as const).map(option=><button key={option.value} type="button" onClick={()=>{setWindowFilter(option.value);setVisibleCount(60);}} className={"rounded-full px-4 py-2 text-xs font-semibold " + (windowFilter===option.value?"bg-teal text-white":"border border-line text-slate dark:border-line-dark")}>{option.label}</button>)}</div></section>
    {loading && <p className="mt-4 text-xs text-slate">Refreshing the latest published directory records…</p>}
    {recent.length ? <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{recent.slice(0,visibleCount).map(tool=><article key={tool.id} className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><div className="flex items-start gap-3"><ToolLogo name={tool.name} website={tool.website}/><div className="min-w-0 flex-1"><h3 className="truncate text-lg font-semibold">{tool.name}</h3><p className="mt-1 text-xs text-slate">{tool.categories[0] || "AI tool"} · {tool.pricingType==="Unknown"?"Pricing not verified":tool.pricingType}</p></div><Sparkles className="h-4 w-4 shrink-0 text-teal"/></div><p className="mt-4 line-clamp-3 text-sm leading-6 text-slate">{tool.description}</p><div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate"><CalendarDays className="h-3.5 w-3.5"/> Published in directory: {formatDate(tool.publishedAt)}</div><div className="mt-3 flex items-center justify-between border-t border-line pt-3 dark:border-line-dark"><span className="text-[11px] text-slate">{tool.verificationEvidence?.checkedAt?"Evidence check recorded":"Evidence not recorded"}</span><Link to={"/tool/"+tool.slug} className="inline-flex items-center gap-1 text-sm font-semibold text-teal">Explore <ArrowUpRight className="h-4 w-4"/></Link></div></article>)}</div> : <div className="mt-5 rounded-2xl border border-dashed border-line p-10 text-center dark:border-line-dark"><RefreshCw className="mx-auto h-7 w-7 text-slate"/><h3 className="mt-3 font-semibold">No dated additions in this window</h3><p className="mt-2 text-sm leading-6 text-slate">Anjal will show listings here when a publication date is available in the directory data. Undated listings are not assigned an invented date.</p><button type="button" onClick={()=>setWindowFilter("all")} className="mt-4 text-sm font-semibold text-teal">Show all dated listings</button></div>}
    {recent.length>visibleCount && <div className="mt-6 text-center"><p className="mb-3 text-xs text-slate">Showing {visibleCount} of {recent.length} dated listings.</p><button type="button" onClick={()=>setVisibleCount(count=>count+60)} className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-teal hover:border-teal dark:border-line-dark">Show 60 more</button></div>}
    <p className="mt-8 text-xs leading-5 text-slate">Radar ordering uses the directory's recorded <code>published_at</code> timestamp, not an inferred launch date. A listing appearing here means it was published in Anjal's directory, not that the vendor launched the product on that date.</p>
  </main>;
}

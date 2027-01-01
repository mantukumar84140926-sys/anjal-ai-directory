import { useMemo, useState } from "react";
import { ArrowUpRight, CalendarClock, Search, ShieldCheck, ShieldAlert, Activity, CheckCircle2, Clock3 } from "lucide-react";
import { Link } from "react-router-dom";
import { useDirectoryTools } from "@/hooks/useDirectoryTools";
import { SEO } from "@/components/SEO";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";

type Filter = "all" | "evidence" | "stale" | "link-only";
const STALE_AFTER_DAYS = 30;
function isStale(value?: string) {
  if (!value) return false;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) && Date.now() - timestamp > STALE_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

function checkedDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export default function ToolDoctor() {
  const { tools, loading } = useDirectoryTools();
  const { session } = useAuth();
  const [recheckingSlug, setRecheckingSlug] = useState<string | null>(null);
  const [recheckMessages, setRecheckMessages] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [visibleCount, setVisibleCount] = useState(100);
  async function requestRecheck(slug: string) {
    if (!supabase || !session) return;
    setRecheckingSlug(slug);
    setRecheckMessages(current => ({ ...current, [slug]: "" }));
    try {
      const { data, error } = await supabase.functions.invoke("ai-tool-doctor-recheck", { body: { slug } });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "The official homepage could not be rechecked.");
      setRecheckMessages(current => ({ ...current, [slug]: "Checked " + new Date(data.checkedAt).toLocaleString() + ". Homepage reachable; " + data.observedFeatures + " capabilities observed. Refresh this page to view the saved evidence record." }));
    } catch (error) {
      let message = error instanceof Error ? error.message : "Recheck failed. Please try again later.";
      // Supabase FunctionsHttpError keeps the function response in context.
      // Read its JSON body so rate limits and validation failures are shown clearly.
      if (error && typeof error === "object" && "context" in error) {
        const response = (error as { context?: unknown }).context;
        if (response instanceof Response) {
          const payload = await response.clone().json().catch(() => null) as { error?: unknown } | null;
          if (typeof payload?.error === "string" && payload.error.trim()) message = payload.error;
        }
      }
      setRecheckMessages(current => ({ ...current, [slug]: message }));
    } finally {
      setRecheckingSlug(null);
    }
  }

  const evidenceChecked = useMemo(() => tools.filter(tool => Boolean(checkedDate(tool.verificationEvidence?.checkedAt))), [tools]);
  const staleChecks = evidenceChecked.filter(tool => isStale(tool.verificationEvidence?.checkedAt));
  const freshChecks = evidenceChecked.length - staleChecks.length;
  const linkOnly = tools.length - evidenceChecked.length;
  const visible = useMemo(() => tools.filter(tool => {
    const hasEvidence = Boolean(checkedDate(tool.verificationEvidence?.checkedAt));
    const stale = isStale(tool.verificationEvidence?.checkedAt);
    const matchesFilter = filter === "all" || (filter === "evidence" ? hasEvidence && !stale : filter === "stale" ? stale : !hasEvidence);
    const matchesQuery = !query.trim() || [tool.name, tool.description, ...tool.categories, ...tool.features, ...tool.tags].join(" ").toLowerCase().includes(query.trim().toLowerCase());
    return matchesFilter && matchesQuery;
  }).sort((a, b) => {
    const aDate = a.verificationEvidence?.checkedAt || "";
    const bDate = b.verificationEvidence?.checkedAt || "";
    if (filter === "stale") return aDate.localeCompare(bDate) || a.name.localeCompare(b.name);
    return bDate.localeCompare(aDate) || a.name.localeCompare(b.name);
  }), [tools, filter, query]);

  return <main id="main-content" className="mx-auto max-w-7xl px-4 py-10 sm:py-14">
    <SEO title="AI Tool Doctor — Check AI Tool Evidence | Anjal AI" description="See which Anjal AI tool listings have recorded official-site verification evidence, what was checked, and what still needs review." canonical={window.location.origin + "/doctor"} />
    <div className="max-w-3xl">
      <div className="inline-flex items-center gap-2 rounded-full border border-teal/20 bg-teal/5 px-3 py-1.5 text-xs font-semibold text-teal"><Activity className="h-3.5 w-3.5"/> ANJAL TRUST SYSTEM</div>
      <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight sm:text-5xl">AI Tool Doctor</h1>
      <p className="mt-4 text-base leading-7 text-slate">A transparent health record for tools listed on Anjal AI. See which listings have recorded official-site checks and which are still only link-listed.</p>
    </div>
    <section className="mt-8 grid gap-3 sm:grid-cols-4">
      <div className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><p className="text-xs font-medium text-slate">Tools in directory</p><p className="mt-2 font-display text-3xl font-semibold tabular-nums">{tools.length.toLocaleString()}</p></div>
      <div className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><p className="flex items-center gap-2 text-xs font-medium text-slate"><CheckCircle2 className="h-4 w-4 text-teal"/> Recorded evidence checks</p><p className="mt-2 font-display text-3xl font-semibold tabular-nums">{evidenceChecked.length.toLocaleString()}</p></div>
      <div className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><p className="flex items-center gap-2 text-xs font-medium text-slate"><Clock3 className="h-4 w-4"/> Link-only / no recorded check</p><p className="mt-2 font-display text-3xl font-semibold tabular-nums">{linkOnly.toLocaleString()}</p></div>
      <div className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark"><p className="text-xs font-medium text-slate">Evidence older than {STALE_AFTER_DAYS} days</p><p className="mt-2 font-display text-3xl font-semibold tabular-nums">{staleChecks.length.toLocaleString()}</p><p className="mt-1 text-xs text-slate">{freshChecks.toLocaleString()} recent checks</p></div>
    </section>
    <section className="mt-8 rounded-2xl border border-line bg-white p-4 dark:border-line-dark dark:bg-surface-dark">
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-line px-3 dark:border-line-dark"><Search className="h-4 w-4 text-slate"/><input aria-label="Search tool listings" value={query} onChange={event => { setQuery(event.target.value); setVisibleCount(100); }} placeholder="Search tools by name or category" className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"/></label>
        <div className="flex flex-wrap gap-2">
          {([{id:"all",label:"All tools"},{id:"evidence",label:"Recent evidence"},{id:"stale",label:"Needs recheck"},{id:"link-only",label:"Link-only"}] as const).map(item=><button key={item.id} type="button" onClick={()=>{ setFilter(item.id); setVisibleCount(100); }} className={"rounded-xl px-4 py-2.5 text-sm font-semibold transition " + (filter===item.id ? "bg-teal text-white" : "border border-line text-slate hover:border-teal dark:border-line-dark")}>{item.label}</button>)}
        </div>
      </div>
      <p className="mt-3 text-xs text-slate">{loading ? "Refreshing verified directory data…" : visible.length.toLocaleString() + " listings shown"}</p>
    </section>
    <section className="mt-5 grid gap-4 md:grid-cols-2">
      {visible.slice(0, visibleCount).map(tool => {
        const evidence = tool.verificationEvidence;
        const date = checkedDate(evidence?.checkedAt);
        const hasEvidence = Boolean(date);
        return <article key={tool.id} className="rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><h2 className="truncate text-lg font-semibold">{tool.name}</h2><p className="mt-1 text-xs text-slate">{tool.categories[0] || "AI tool"} · {tool.pricingType === "Unknown" ? "Pricing not verified" : tool.pricingType}</p></div>
            <span className={"inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold " + (hasEvidence && !isStale(evidence?.checkedAt) ? "bg-teal/10 text-teal" : "bg-amber-500/10 text-amber-700 dark:text-amber-300")}>{hasEvidence && !isStale(evidence?.checkedAt) ? <ShieldCheck className="h-3.5 w-3.5"/> : <ShieldAlert className="h-3.5 w-3.5"/>}{hasEvidence ? (isStale(evidence?.checkedAt) ? "Stale evidence" : "Evidence checked") : "Link-only"}</span>
          </div>
          {hasEvidence ? <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate"><CalendarClock className="h-3.5 w-3.5"/> Last automated evidence check: {date} · {isStale(evidence?.checkedAt) ? "Recheck recommended" : "Within 30 days"}</div>
            {evidence?.manualRecheck?.checkedAt && <p className="text-xs text-slate">Latest on-demand homepage check: {checkedDate(evidence.manualRecheck.checkedAt)} · {evidence.manualRecheck.homepageReachable ? "Homepage reachable" : "Homepage not confirmed"}</p>}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-line/50 p-3 dark:bg-white/5"><span className="block text-slate">Homepage</span><strong className="mt-1 block">{evidence?.homepageReachable ? "Reachable" : "Not confirmed"}</strong></div>
              <div className="rounded-xl bg-line/50 p-3 dark:bg-white/5"><span className="block text-slate">Capabilities found</span><strong className="mt-1 block">{evidence?.verifiedFeatures?.length || 0}</strong></div>
            </div>
            {evidence?.homepageTitle && <p className="text-xs leading-5 text-slate">Official page title: {evidence.homepageTitle}</p>}
            {Boolean(evidence?.verifiedFeatures?.length) && <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-slate">{evidence?.verifiedFeatures?.slice(0,3).map(feature=><li key={feature}>{feature}</li>)}</ul>}
            <p className="text-[11px] text-slate">{evidence?.publishedAutomatically ? "Passed the automated publication evidence threshold." : "Evidence was recorded; automated publication was not confirmed."}{typeof evidence?.qualityScore==="number" ? " Evidence score: " + evidence.qualityScore + "/100." : ""}</p>
          </div> : <p className="mt-4 rounded-xl bg-line/50 p-3 text-xs leading-5 text-slate dark:bg-white/5">This listing currently has no recorded automated verification evidence in the public directory data. Its official link is listed, but Anjal does not label it verified.</p>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 dark:border-line-dark"><span className="text-[11px] text-slate">{hasEvidence ? "Automated evidence record" : "Verification pending"}</span><div className="flex flex-wrap items-center gap-3">{tool.id.startsWith("auto-") && (session ? <button type="button" disabled={recheckingSlug === tool.slug} onClick={() => requestRecheck(tool.slug)} className="rounded-full border border-teal/40 px-3 py-2 text-xs font-semibold text-teal disabled:opacity-50">{recheckingSlug === tool.slug ? "Checking official site…" : "Recheck official site"}</button> : <Link to="/account" className="text-xs font-semibold text-teal">Sign in to request recheck</Link>)}<Link to={"/tool/" + tool.slug} className="inline-flex items-center gap-1 text-sm font-semibold text-teal">Tool details <ArrowUpRight className="h-4 w-4"/></Link></div></div>
          {recheckMessages[tool.slug] && <p role="status" className="mt-3 rounded-xl bg-line/50 p-3 text-xs leading-5 text-slate dark:bg-white/5">{recheckMessages[tool.slug]}</p>}
        </article>;
      })}
    </section>
    {visible.length===0 && <div className="mt-8 rounded-2xl border border-dashed border-line p-10 text-center text-sm text-slate dark:border-line-dark">No matching tools. Try another search or filter.</div>}
    {visible.length>visibleCount && <div className="mt-6 text-center"><p className="mb-3 text-xs text-slate">Showing {visibleCount} of {visible.length} matching listings.</p><button type="button" onClick={()=>setVisibleCount(count=>count+100)} className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-teal hover:border-teal dark:border-line-dark">Show 100 more</button></div>}
    <aside className="mt-10 rounded-2xl border border-line bg-line/30 p-5 text-sm leading-6 text-slate dark:border-line-dark dark:bg-white/5"><strong className="text-ink dark:text-white">What this check means:</strong> An evidence check records whether the official homepage returned usable metadata and whether capability evidence could be extracted from the official page or a linked GitHub README. It is not a security audit, malware scan, uptime guarantee, pricing verification, or hands-on product test. A score here measures evidence completeness for directory review—not overall product quality.</aside>
  </main>;
}

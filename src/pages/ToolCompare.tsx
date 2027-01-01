import { useMemo } from "react";
import { ArrowUpRight, GitCompareArrows, Plus, X, ShieldCheck, ShieldAlert } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { useDirectoryTools } from "@/hooks/useDirectoryTools";
import { SEO } from "@/components/SEO";
import type { Tool } from "@/types/tool";

const MAX_TOOLS = 3;

function Value({ children }: { children: React.ReactNode }) {
  return <div className="min-w-0 px-4 py-4 text-sm leading-6 text-ink dark:text-porcelain">{children}</div>;
}

export default function ToolCompare() {
  const { tools, loading } = useDirectoryTools();
  const [params, setParams] = useSearchParams();
  const requestedSlugs = (params.get("tools") || "").split(",").map(value => value.trim()).filter(Boolean);
  const selectedSlugs = requestedSlugs.filter((slug, index, values) => values.indexOf(slug) === index && tools.some(tool => tool.slug === slug)).slice(0, MAX_TOOLS);
  const selected = useMemo(() => selectedSlugs.map(slug => tools.find(tool => tool.slug === slug)).filter((tool): tool is Tool => Boolean(tool)), [selectedSlugs, tools]);
  const addTool = (slug: string) => {
    if (!slug || selectedSlugs.includes(slug) || selectedSlugs.length >= MAX_TOOLS) return;
    const next = [...selectedSlugs, slug];
    setParams(next.length ? { tools: next.join(",") } : {}, { replace: true });
  };
  const removeTool = (slug: string) => {
    const next = selectedSlugs.filter(value => value !== slug);
    setParams(next.length ? { tools: next.join(",") } : {}, { replace: true });
  };
  const available = tools.filter(tool => !selectedSlugs.includes(tool.slug));
  const hasEvidence = (tool: Tool) => Boolean(tool.verificationEvidence?.checkedAt);
  const displayList = (values: string[]) => values.length ? values.join(", ") : "Not recorded";
  const pricing = (tool: Tool) => tool.pricingType === "Unknown" ? "Not verified" : tool.pricingType;
  const rating = (tool: Tool) => tool.rating == null ? "No user rating recorded" : tool.rating.toFixed(1) + (tool.reviewCount ? " / 5 · " + tool.reviewCount + " reviews" : " / 5");
  const evidenceLabel = (tool: Tool) => hasEvidence(tool) ? "Automated evidence recorded" : "No automated evidence record";
  const rows: { label: string; value: (tool: Tool) => React.ReactNode }[] = [
    { label: "Category", value: tool => displayList(tool.categories) },
    { label: "What it does", value: tool => tool.description || "Description not recorded" },
    { label: "Pricing", value: pricing },
    { label: "Platforms", value: tool => displayList(tool.platforms) },
    { label: "Listed capabilities", value: tool => displayList(tool.features) },
    { label: "Tags", value: tool => displayList(tool.tags) },
    { label: "User rating", value: rating },
    { label: "Verification evidence", value: tool => <span className="inline-flex items-center gap-2">{hasEvidence(tool) ? <ShieldCheck className="h-4 w-4 text-teal"/> : <ShieldAlert className="h-4 w-4 text-amber-600"/>}{evidenceLabel(tool)}</span> },
    { label: "Last evidence check", value: tool => tool.verificationEvidence?.checkedAt ? new Date(tool.verificationEvidence.checkedAt).toLocaleDateString(undefined, {year:"numeric",month:"short",day:"numeric"}) : "Not recorded" },
    { label: "Evidence completeness score", value: tool => typeof tool.verificationEvidence?.qualityScore === "number" ? tool.verificationEvidence.qualityScore + " / 100" : "Not recorded" },
  ];

  return <main id="main-content" className="mx-auto max-w-7xl px-4 py-10 sm:py-14">
    <SEO title="Smart AI Tool Comparison — Compare Features & Evidence | Anjal AI" description="Compare up to three AI tools side by side using available directory details, pricing notes, capabilities and verification evidence." canonical={window.location.origin + "/compare"} />
    <div className="max-w-3xl">
      <div className="inline-flex items-center gap-2 rounded-full border border-teal/20 bg-teal/5 px-3 py-1.5 text-xs font-semibold text-teal"><GitCompareArrows className="h-3.5 w-3.5"/> ANJAL DECISION WORKSPACE</div>
      <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Smart AI Comparison Engine</h1>
      <p className="mt-4 text-base leading-7 text-slate">Compare up to three tools side by side. Anjal shows what its directory actually knows—and marks missing or unverified details instead of guessing.</p>
    </div>

    <section className="mt-8 rounded-2xl border border-line bg-white p-5 dark:border-line-dark dark:bg-surface-dark">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Your comparison</h2><p className="mt-1 text-xs text-slate">{selected.length} of {MAX_TOOLS} tools selected</p></div><Link to="/finder" className="text-sm font-semibold text-teal hover:underline">Find more AI tools</Link></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {Array.from({length:MAX_TOOLS},(_,index)=>{
          const tool=selected[index];
          return <div key={index} className="min-w-0 rounded-xl border border-line p-3 dark:border-line-dark">
            {tool ? <div className="flex min-h-14 items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{tool.name}</p><p className="mt-1 text-xs text-slate">{tool.categories[0] || "AI tool"}</p></div><button type="button" onClick={()=>removeTool(tool.slug)} aria-label={"Remove "+tool.name} className="rounded-lg p-1.5 text-slate hover:bg-line/60 hover:text-ink dark:hover:bg-white/10"><X className="h-4 w-4"/></button></div> : <label className="block"><span className="text-xs font-semibold text-slate">Add tool {index+1}</span><select value="" onChange={event=>addTool(event.target.value)} disabled={selected.length>=MAX_TOOLS || available.length===0} className="mt-2 w-full rounded-xl border border-line bg-transparent p-3 text-sm outline-none disabled:opacity-50 dark:border-line-dark"><option value="">Choose an AI tool…</option>{available.map(option=><option key={option.slug} value={option.slug}>{option.name}</option>)}</select></label>}
          </div>;
        })}
      </div>
      {selected.length<2 && <p className="mt-4 rounded-xl bg-line/40 p-3 text-xs leading-5 text-slate dark:bg-white/5">Select at least two tools to see a side-by-side comparison. You can compare up to three.</p>}
    </section>

    {selected.length>=2 && <section className="mt-6 overflow-hidden rounded-2xl border border-line bg-white dark:border-line-dark dark:bg-surface-dark">
      <div className="grid" style={{gridTemplateColumns:"minmax(145px, .8fr) repeat(" + selected.length + ", minmax(190px, 1fr))"}}>
        <div className="border-b border-line bg-line/40 px-4 py-4 text-xs font-bold uppercase tracking-wide text-slate dark:border-line-dark dark:bg-white/5">Compare details</div>
        {selected.map(tool=><div key={tool.id} className="border-b border-l border-line p-4 dark:border-line-dark"><h2 className="font-semibold">{tool.name}</h2><Link to={"/tool/"+tool.slug} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal">Full profile <ArrowUpRight className="h-3 w-3"/></Link><a href={tool.website} target="_blank" rel="noreferrer" className="ml-3 inline-flex items-center gap-1 text-xs font-semibold text-slate hover:text-teal">Official site <ArrowUpRight className="h-3 w-3"/></a></div>)}
        {rows.map(row=><div key={row.label} className="contents"><div className="border-b border-line bg-line/30 px-4 py-4 text-xs font-semibold text-slate dark:border-line-dark dark:bg-white/[.03]">{row.label}</div>{selected.map(tool=><div key={tool.id+"-"+row.label} className="border-b border-l border-line dark:border-line-dark"><Value>{row.value(tool)}</Value></div>)}</div>)}
      </div>
    </section>}

    {selected.length>0 && <section className="mt-6 rounded-2xl border border-line p-5 dark:border-line-dark"><h2 className="font-semibold">How to read this comparison</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate"><li>“Not verified” means the directory does not currently hold reliable pricing or feature data for that listing.</li><li>An automated evidence record is not a hands-on product test, security audit or endorsement.</li><li>Compare the listed information first, then confirm current capabilities, pricing and privacy terms with each provider.</li></ul></section>}

    {selected.length===0 && <section className="mt-8 rounded-2xl border border-dashed border-line p-8 text-center dark:border-line-dark"><Plus className="mx-auto h-7 w-7 text-teal"/><h2 className="mt-3 text-lg font-semibold">Start with two tools</h2><p className="mt-2 text-sm text-slate">Choose tools above, or open any listing and use its Compare action.</p><Link to="/finder" className="mt-5 inline-flex rounded-full bg-teal px-5 py-3 text-sm font-semibold text-white">Browse AI tools</Link></section>}
    {loading && <p className="mt-5 text-xs text-slate">Loading the latest directory records…</p>}
  </main>;
}

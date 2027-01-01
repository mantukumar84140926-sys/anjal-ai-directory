import { useEffect, useMemo } from "react";
import { ArrowLeft, ExternalLink, ShieldCheck, Tag, GitCompareArrows, Sparkles } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useDirectoryTools } from "@/hooks/useDirectoryTools";
import { ToolLogo } from "@/components/ToolLogo";
import { SEO } from "@/components/SEO";
import { trackToolView } from "@/lib/analytics";
import { toolProfiles } from "@/data/toolProfiles";
import { FavoriteButton } from "@/components/FavoriteButton";
import { ToolReviews } from "@/components/ToolReviews";

const SITE_URL = (import.meta.env.VITE_SITE_URL || "https://anjal-ai-directory.vercel.app").replace(/\/$/, "");

export default function ToolDetail() {
  const { tools, loading } = useDirectoryTools();
  const { slug } = useParams();
  const tool = tools.find(t => t.slug === slug);

  useEffect(() => { if (tool) trackToolView(tool.slug); }, [tool]);

  const related = useMemo(() => {
    if (!tool) return [];
    return tools
      .filter(t => t.id !== tool.id)
      .map(t => {
        const sharedCategories = t.categories.filter(c => tool.categories.includes(c)).length;
        const sharedTags = t.tags.filter(tag => tool.tags.includes(tag)).length;
        const sharedPlatforms = t.platforms.filter(p => tool.platforms.includes(p)).length;
        const samePricing = tool.pricingType !== "Unknown" && t.pricingType === tool.pricingType ? 1 : 0;
        return { tool: t, score: sharedCategories * 6 + sharedTags * 3 + sharedPlatforms * 2 + samePricing };
      })
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
      .slice(0, 8)
      .map(x => x.tool);
  }, [tool, tools]);

  if (!tool && loading) return <div className="mx-auto max-w-5xl px-4 py-20"><p className="text-slate">Loading AI tool details…</p></div>;
  if (!tool) return <div className="mx-auto max-w-5xl px-4 py-20"><SEO title="AI tool not found — Anjal AI" description="The requested AI tool listing was not found." noindex/><h1 className="text-3xl font-semibold">Tool not found</h1><Link to="/" className="mt-4 inline-block text-teal">Back to AI tools directory</Link></div>;

  const profile = toolProfiles[tool.slug];
  const category = tool.categories[0] || "AI Tools";
  const canonical = `${SITE_URL}/tool/${tool.slug}`;
  const pricingLabel = tool.pricingType === "Unknown" ? "Not verified" : tool.pricingType;
  const rawTitle = `${tool.name} — ${category} AI Tool | Anjal AI`;
  const fallbackTitle = rawTitle.length <= 60 ? rawTitle : `${tool.name} — AI Tool | Anjal AI`;
  const title = tool.seoTitle || profile?.seoTitle || fallbackTitle;
  const rawDescription = `${tool.name} is an AI ${category.toLowerCase()} tool listed in Anjal AI. Discover what it is, explore directory information, and visit the official website.`;
  const fallbackDescription = rawDescription.length <= 160 ? rawDescription : `${tool.name} is an AI ${category.toLowerCase()} tool in the Anjal AI directory. Explore its official website and listing information.`;
  const description = tool.seoDescription || profile?.seoDescription || fallbackDescription;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: tool.name,
        description,
        url: tool.website,
        applicationCategory: category,
        operatingSystem: tool.platforms.join(", "),
        isPartOf: { "@type": "WebSite", name: "Anjal AI", url: SITE_URL },
        mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
        sameAs: [tool.website],
        ...(tool.lastVerified ? { dateModified: tool.lastVerified } : {})
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "AI Tools", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: category, item: `${SITE_URL}/category/${tool.categories[0] || "other"}` },
          { "@type": "ListItem", position: 3, name: tool.name, item: canonical }
        ]
      }
    ]
  };

  return <div className="mx-auto max-w-5xl px-4 py-10">
    <SEO title={title} description={description} canonical={canonical} noindex={!profile && tool.verificationStatus !== "Automated checks passed"} jsonLd={jsonLd} />
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-slate">
      <Link to="/" className="hover:text-teal">AI Tools</Link><span>›</span>
      <Link to={`/category/${tool.categories[0] || "other"}`} className="hover:text-teal">{category}</Link><span>›</span>
      <span className="font-medium text-ink dark:text-white">{tool.name}</span>
    </nav>
    <div className="mt-4 flex flex-wrap items-center gap-3 text-sm"><Link to="/" className="inline-flex items-center gap-2 text-slate hover:text-teal"><ArrowLeft className="h-4 w-4" /> All AI tools</Link><span className="text-slate">•</span><Link to="/finder" className="text-slate hover:text-teal">AI Tool Finder</Link></div>
    <section className="mt-6 rounded-3xl border border-line bg-white p-6 shadow-card dark:border-line-dark dark:bg-surface-dark sm:p-10">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <ToolLogo name={tool.name} website={tool.website} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2"><span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">{category}</span><span className="rounded-full bg-line/70 px-3 py-1 text-xs dark:bg-white/10">{pricingLabel}</span></div>
          <h1 className="mt-4 break-words text-4xl font-semibold">{tool.name}</h1>
          <p className="mt-4 max-w-3xl text-slate">{profile?.overview || description}</p>
          <div className="mt-6 flex flex-wrap gap-3"><Link to={`/go/${tool.slug}`} className="inline-flex items-center gap-2 rounded-xl bg-teal px-5 py-3 font-semibold text-white hover:opacity-90">Visit official website <ExternalLink className="h-4 w-4" /></Link><Link to={`/claim/${tool.slug}`} className="inline-flex items-center gap-2 rounded-xl border border-line px-5 py-3 font-semibold hover:border-teal dark:border-line-dark">Claim this listing</Link><Link to={`/compare?tools=${encodeURIComponent(tool.slug)}`} className="inline-flex items-center gap-2 rounded-xl border border-line px-5 py-3 font-semibold hover:border-teal dark:border-line-dark"><GitCompareArrows className="h-4 w-4"/> Compare tools</Link><Link to={`/alternatives/${tool.slug}`} className="inline-flex items-center gap-2 rounded-xl border border-line px-5 py-3 font-semibold hover:border-teal dark:border-line-dark"><Sparkles className="h-4 w-4"/> Find alternatives</Link><Link to={`/trust?tool=${encodeURIComponent(tool.slug)}`} className="inline-flex items-center gap-2 rounded-xl border border-line px-5 py-3 font-semibold hover:border-teal dark:border-line-dark"><ShieldCheck className="h-4 w-4"/> Trust evidence</Link><FavoriteButton toolSlug={tool.slug}/></div>
        </div>
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-3"><div className="rounded-2xl bg-line/40 p-4 dark:bg-white/5"><p className="text-xs text-slate">Pricing</p><p className="mt-1 font-semibold">{pricingLabel}</p></div><div className="rounded-2xl bg-line/40 p-4 dark:bg-white/5"><p className="text-xs text-slate">Platforms</p><p className="mt-1 font-semibold">{tool.platforms.join(", ")}</p></div><div className="rounded-2xl bg-line/40 p-4 dark:bg-white/5"><p className="text-xs text-slate">Verification</p><p className="mt-1 flex items-center gap-1 font-semibold"><ShieldCheck className="h-4 w-4 text-teal" /> {tool.verificationStatus === "link-only" ? "Website link checked" : tool.verificationStatus}</p></div></div>
      <div className="mt-8"><h2 className="text-xl font-semibold">About {tool.name}</h2><p className="mt-3 text-sm leading-7 text-slate">{profile?.overview || tool.description || `Explore ${tool.name} and verify its current features on the official website.`}</p>{profile && <div className="mt-8 grid gap-8 md:grid-cols-2"><section><h3 className="text-lg font-semibold">What it can help with</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate">{profile.bestFor.map(item=><li key={item}>{item}</li>)}</ul></section><section><h3 className="text-lg font-semibold">A practical evaluation workflow</h3><ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate">{profile.workflow.map(item=><li key={item}>{item}</li>)}</ol></section><section className="md:col-span-2"><h3 className="text-lg font-semibold">What to check before choosing</h3><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate">{profile.considerations.map(item=><li key={item}>{item}</li>)}</ul><p className="mt-4 text-sm text-slate">Source: <a className="text-teal underline" href={profile.sourceUrl} target="_blank" rel="noreferrer">{profile.sourceLabel}</a></p></section>{profile.faq && <section className="md:col-span-2"><h3 className="text-lg font-semibold">Frequently asked questions</h3>{profile.faq.map(item=><div className="mt-4" key={item.question}><h4 className="font-semibold">{item.question}</h4><p className="mt-1 text-sm leading-6 text-slate">{item.answer}</p></div>)}</section>}</div>}{!profile && tool.verificationStatus === "Automated checks passed" && <section className="mt-8 border-t border-line pt-8 dark:border-line-dark"><h2 className="text-xl font-semibold">Verified product features</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate">{tool.features.map((feature, index)=><li key={index}>{feature}</li>)}</ul><p className="mt-4 text-sm text-slate">This listing passed automated homepage and product-metadata checks. Confirm current capabilities, pricing and privacy terms on the official provider website.</p></section>}{tool.tags.length>0&&<div className="mt-4 flex flex-wrap gap-2">{tool.tags.map(tag=><span key={tag} className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-xs dark:border-line-dark"><Tag className="h-3 w-3"/>{tag}</span>)}</div>}</div>
      <ToolReviews toolSlug={tool.slug}/>
      {related.length > 0 && <section className="mt-10 border-t border-line pt-8 dark:border-line-dark"><h2 className="text-xl font-semibold">More {category} AI tools</h2><p className="mt-2 text-sm text-slate">Explore related tools in the same category.</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{related.map(t=><Link key={t.id} to={`/tool/${t.slug}`} className="rounded-2xl border border-line p-4 transition hover:border-teal dark:border-line-dark"><span className="font-semibold">{t.name}</span><span className="mt-1 block text-xs text-slate">{t.categories[0] || "AI Tool"}</span></Link>)}</div></section>}
    </section>
  </div>;
}

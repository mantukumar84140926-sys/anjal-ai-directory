import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useDirectoryTools } from "@/hooks/useDirectoryTools";
import { categories } from "@/data/categories";
import { ToolCard } from "@/components/ToolCard";
import { SEO } from "@/components/SEO";

const SITE_URL = (import.meta.env.VITE_SITE_URL || "https://anjal-ai-directory.vercel.app").replace(/\/$/, "");

const editorialGuides: Record<string, {
  heading: string;
  intro: string;
  checks: string[];
  featured: { slug: string; label: string }[];
  relatedCategory: { slug: string; label: string };
}> = {
  research: {
    heading: "How to choose an AI research tool",
    intro: "AI research tools can help discover sources, summarize material and organize a first-pass investigation. The most useful choice depends on whether you need current web search, academic literature discovery, document analysis or a longer evidence-backed report. Treat generated answers as a starting point and verify important claims in the original sources.",
    checks: [
      "Source quality: prefer primary documents, original research and reputable publishers over unsupported summaries.",
      "Citation checking: open each cited page and confirm it supports the claim beside the citation.",
      "Freshness: check publication dates and whether the question needs current information.",
      "Research depth: distinguish quick answers from multi-step research and document analysis.",
      "Privacy: review how uploaded files and queries are handled before sharing confidential material."
    ],
    featured: [
      { slug: "perplexity", label: "Perplexity AI — web search with cited answers" },
      { slug: "chatgpt", label: "ChatGPT — research planning and synthesis" },
      { slug: "poe", label: "Poe — compare specialist bots and models" }
    ],
    relatedCategory: { slug: "education", label: "Explore AI tools for education" }
  },
  marketing: {
    heading: "How to choose AI marketing and SEO tools",
    intro: "Marketing AI tools support different jobs: keyword and topic research, content optimization, campaign planning, creative production and workflow automation. Start with one measurable outcome, such as improving a useful article or reducing repetitive campaign work. Avoid choosing software by its feature count alone; test it against your actual process.",
    checks: [
      "Search intent: make sure each page answers one clear audience need rather than repeating a keyword.",
      "Editorial quality: add original examples, reliable sources and human review before publishing AI-assisted copy.",
      "Measurement: track impressions, clicks, conversions and assisted traffic instead of relying only on content scores.",
      "Workflow fit: verify integrations, approval steps and export options before connecting production accounts.",
      "Cost and privacy: check plan limits, data retention and commercial-use terms on the provider's official website."
    ],
    featured: [
      { slug: "surfer-ai", label: "Surfer SEO — content optimization and AI visibility" },
      { slug: "make", label: "Make — marketing workflow automation" },
      { slug: "chatgpt", label: "ChatGPT — briefs, outlines and campaign drafts" }
    ],
    relatedCategory: { slug: "research", label: "Explore AI research tools" }
  }
};

export default function CategoryDetail() {
  const { tools } = useDirectoryTools();
  const { category: slug } = useParams();
  const category = categories.find(c => c.slug === slug);

  const matches = useMemo(() => {
    if (!category) return [];
    return tools.filter(t => t.categories.includes(category.slug));
  }, [category, tools]);

  if (!category) {
    return <main className="mx-auto max-w-5xl px-4 py-20"><SEO title="AI category not found — Anjal AI" description="The requested AI tools category was not found." noindex /><h1 className="text-3xl font-semibold">Category not found</h1><Link to="/" className="mt-4 inline-block text-teal">Back to AI tools</Link></main>;
  }

  const canonical = `${SITE_URL}/category/${category.slug}`;
  const heading = category.slug === "ai-assistants" ? "AI Assistants & Chatbots" : `${category.name} AI Tools`;
  const description = matches.length === 0
    ? `${category.name} AI tools are being organized in the Anjal AI directory. Explore related categories and official product listings while this collection is expanded.`
    : category.slug === "ai-assistants"
      ? `Explore ${matches.length} AI assistants and chatbots in the Anjal AI directory. Browse independent listings, compare related tools and visit official websites.`
      : `Explore ${matches.length} ${category.name} AI tools in the Anjal AI directory. Browse independent listings, compare related tools and visit official tool websites.`;
  const guide = editorialGuides[category.slug];
  const itemList = matches.slice(0, 50).map((tool, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: tool.name,
    url: `${SITE_URL}/tool/${tool.slug}`
  }));
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: `${heading} | Anjal AI`,
        description,
        url: canonical,
        isPartOf: { "@type": "WebSite", name: "Anjal AI", url: SITE_URL }
      },
      {
        "@type": "ItemList",
        name: heading,
        numberOfItems: matches.length,
        itemListElement: itemList
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "AI Tools", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: category.name, item: canonical }
        ]
      }
    ]
  };

  return <main className="mx-auto max-w-7xl px-4 py-10">
    <SEO title={`${heading} | Anjal AI`} description={description} canonical={canonical} noindex={matches.length === 0} jsonLd={jsonLd} />
    <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-slate">
      <Link to="/" className="hover:text-teal">AI Tools</Link><span>›</span><span className="font-medium text-ink dark:text-white">{category.name}</span>
    </nav>
    <section className="mt-6 rounded-3xl border border-line bg-white p-7 shadow-card dark:border-line-dark dark:bg-surface-dark">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-slate hover:text-teal"><ArrowLeft className="h-4 w-4" /> All AI tools</Link>
      <h1 className="mt-5 text-4xl font-semibold sm:text-5xl">{heading}</h1>
      <p className="mt-4 max-w-3xl text-slate">{description}</p>
      <div className="mt-4 flex flex-wrap gap-2 text-sm text-slate"><span>{matches.length} tools in this category</span><Link to="/finder" className="text-teal hover:underline">Find a tool</Link><Link to="/" className="text-teal hover:underline">Browse all tools</Link></div>
    </section>
    {guide && <section className="mt-8 rounded-3xl border border-line bg-white p-7 dark:border-line-dark dark:bg-surface-dark">
      <h2 className="text-2xl font-semibold">{guide.heading}</h2>
      <p className="mt-3 max-w-4xl text-sm leading-7 text-slate">{guide.intro}</p>
      <h3 className="mt-6 text-lg font-semibold">What to compare</h3>
      <ul className="mt-3 grid gap-3 text-sm leading-6 text-slate md:grid-cols-2">{guide.checks.map(item => <li key={item} className="rounded-xl bg-line/40 p-4 dark:bg-white/5">{item}</li>)}</ul>
      <h3 className="mt-6 text-lg font-semibold">Useful tools to explore</h3>
      <ul className="mt-3 grid gap-2 text-sm">{guide.featured.map(item => <li key={item.slug}><Link className="text-teal underline underline-offset-4 hover:opacity-80" to={`/tool/${item.slug}`}>{item.label}</Link></li>)}</ul>
      <p className="mt-5 text-sm"><Link className="text-teal underline underline-offset-4" to={`/category/${guide.relatedCategory.slug}`}>{guide.relatedCategory.label}</Link></p>
    </section>}
    <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {matches.map(tool => <ToolCard key={tool.id} tool={tool} />)}
    </div>
  </main>;
}

import { useEffect, useMemo, useState } from "react";
import type { Tool } from "@/types/tool";
import { normalizeToolName, normalizeToolWebsiteIdentity, tools as curatedTools } from "@/data/tools";
import { supabase } from "@/lib/supabase";
import generatedAutopilotRows from "@/data/autopilotTools.generated.json";

type PublishedRow = {
  id: string;
  name: string;
  slug: string | null;
  official_url: string;
  category: string | null;
  short_description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  features: unknown;
  pricing_status: string | null;
  verified_at: string | null;
  source_url: string | null;
};

const categoryAliases: Record<string, string> = {
  assistant: "ai-assistants", chatbot: "ai-assistants", agent: "ai-assistants",
  writing: "writing", code: "coding", developer: "developer-tools",
  image: "image-generation", design: "design", video: "video-generation",
  audio: "audio-music", music: "audio-music", research: "research",
  education: "education", marketing: "marketing", productivity: "productivity",
  business: "business", presentation: "presentation",
};

function toTool(row: PublishedRow): Tool | null {
  if (!row.name || !row.slug || !row.official_url) return null;
  let website: URL;
  try { website = new URL(row.official_url); } catch { return null; }
  if (website.protocol !== "https:") return null;
  const rawCategory = (row.category || "other").toLowerCase();
  const category = categoryAliases[rawCategory] || (
    ["ai-assistants","writing","coding","developer-tools","image-generation","design","video-generation","audio-music","research","education","marketing","productivity","business","presentation","other"].includes(rawCategory)
      ? rawCategory : "other"
  );
  const features = Array.isArray(row.features)
    ? row.features.filter((value): value is string => typeof value === "string").slice(0, 8)
    : [];
  return {
    id: `auto-${row.id}`,
    name: row.name,
    slug: row.slug,
    logo: row.name.slice(0, 2).toUpperCase(),
    website: website.toString(),
    description: row.seo_description || row.short_description || `Discover ${row.name}, an AI tool in the ${category.replace(/-/g, " ")} category.`,
    categories: [category],
    pricingType: row.pricing_status === "free" ? "Free" : row.pricing_status === "freemium" ? "Freemium" : row.pricing_status === "paid" ? "Paid" : "Unknown",
    platforms: ["Web"],
    rating: null,
    reviewCount: 0,
    features,
    tags: [category, "new AI tool"],
    isTrending: false,
    isFeatured: false,
    isNew: true,
    verificationStatus: "Automated checks passed",
    sourceUrl: row.source_url || undefined,
    dataSource: "Anjal AI automated discovery",
    verificationScope: "Homepage availability, product metadata and source evidence checked automatically.",
    lastVerified: row.verified_at || undefined,
    seoTitle: row.seo_title || undefined,
    seoDescription: row.seo_description || row.short_description || undefined,
  };
}

const generatedPublishedTools = (generatedAutopilotRows as PublishedRow[])
  .map(toTool)
  .filter((tool): tool is Tool => Boolean(tool));

export function useDirectoryTools() {
  const [published, setPublished] = useState<Tool[]>(() => generatedPublishedTools);
  const [loading, setLoading] = useState(Boolean(supabase));

  useEffect(() => {
    let active = true;
    if (!supabase) { setLoading(false); return; }
    supabase
      .from("ai_tool_discoveries")
      .select("id,name,slug,official_url,category,short_description,seo_title,seo_description,features,pricing_status,verified_at,source_url")
      .eq("publication_status", "published")
      .eq("verification_status", "verified")
      .order("published_at", { ascending: false })
      .limit(500)
      .then(({ data, error }) => {
        if (!active) return;
        if (!error && data) {
          setPublished([
            ...(data as PublishedRow[]).map(toTool).filter((tool): tool is Tool => Boolean(tool)),
            ...generatedPublishedTools,
          ]);
        }
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const directoryTools = useMemo(() => {
    const slugs = new Set(curatedTools.map(tool => tool.slug));
    const names = new Set(curatedTools.map(tool => normalizeToolName(tool.name)));
    const websites = new Set(curatedTools.map(tool => normalizeToolWebsiteIdentity(tool.website)));

    const additions = published.filter(tool => {
      const slug = tool.slug.trim().toLowerCase();
      const name = normalizeToolName(tool.name);
      const website = normalizeToolWebsiteIdentity(tool.website);
      if (!slug || !name || !website || slugs.has(slug) || names.has(name) || websites.has(website)) {
        return false;
      }
      slugs.add(slug);
      names.add(name);
      websites.add(website);
      return true;
    });

    // Keep verified discoveries newest-first while deduplicating by the same
    // normalized product identity used by the curated catalog.
    return [...additions, ...curatedTools];
  }, [published]);

  return { tools: directoryTools, loading };
}

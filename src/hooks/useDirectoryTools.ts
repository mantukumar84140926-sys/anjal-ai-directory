import { useEffect, useMemo, useState } from "react";
import type { Tool } from "@/types/tool";


const normalizeToolName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const normalizeToolWebsiteIdentity = (value: string) => {
  try {
    const url = new URL(value);
    return url.hostname.replace(/^www\\./i, "").toLowerCase() + url.pathname.replace(/\\/+$/, "").toLowerCase();
  } catch {
    return value.toLowerCase().trim().replace(/\\/+$/, "");
  }
};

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
  published_at?: string | null;
  source_url: string | null;
  source_evidence?: unknown;
  quality_score?: number | null;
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
    verificationEvidence: (() => {
      const evidence = row.source_evidence && typeof row.source_evidence === "object" ? row.source_evidence as Record<string, unknown> : {};
      const automated = evidence.automated_verification && typeof evidence.automated_verification === "object" ? evidence.automated_verification as Record<string, unknown> : {};
      const stringValue = (value: unknown) => typeof value === "string" ? value : undefined;
      const booleanValue = (value: unknown) => typeof value === "boolean" ? value : undefined;
      const featureList = Array.isArray(automated.verified_features) ? automated.verified_features.filter((value): value is string => typeof value === "string") : [];
      const manual = evidence.manual_recheck && typeof evidence.manual_recheck === "object" ? evidence.manual_recheck as Record<string, unknown> : {};
      const manualFeatures = Array.isArray(manual.observed_features) ? manual.observed_features.filter((value): value is string => typeof value === "string") : [];
      const score = typeof row.quality_score === "number" ? row.quality_score : typeof automated.quality_score === "number" ? automated.quality_score : undefined;
      return {
        checkedAt: stringValue(automated.checked_at), homepageReachable: booleanValue(automated.homepage_reachable),
        homepageTitle: stringValue(automated.homepage_title), homepageDescription: stringValue(automated.homepage_description),
        verifiedFeatures: featureList, githubReadmeChecked: booleanValue(automated.github_readme_checked),
        githubReadmeUrl: stringValue(automated.github_readme_url) || null, aiRelevance: booleanValue(automated.ai_relevance),
        sourceEvidencePresent: booleanValue(automated.source_evidence_present), qualityScore: score,
        scoreBreakdown: {
          httpsUrl: website.protocol === "https:",
          homepageReachable: booleanValue(automated.homepage_reachable) === true,
          descriptionQuality: (stringValue(automated.homepage_description) || "").length >= 80,
          aiRelevance: booleanValue(automated.ai_relevance) === true,
          productIdentityMatch: booleanValue(automated.name_match) === true,
          sourceEvidencePresent: booleanValue(automated.source_evidence_present) === true,
        },
        publishedAutomatically: booleanValue(automated.published_automatically),
        manualRecheck: {
          checkedAt: stringValue(manual.checked_at),
          homepageReachable: booleanValue(manual.homepage_reachable),
          homepageTitle: stringValue(manual.homepage_title),
          homepageDescription: stringValue(manual.homepage_description),
          observedFeatures: manualFeatures,
          status: stringValue(manual.status),
        },
      };
    })(),
    dataSource: "Anjal AI automated discovery",
    verificationScope: "Homepage availability, product metadata and source evidence checked automatically.",
    lastVerified: row.verified_at || undefined,
    publishedAt: row.published_at || undefined,
    seoTitle: row.seo_title || undefined,
    seoDescription: row.seo_description || row.short_description || undefined,
  };
}

type DirectoryBase = { curatedTools: Tool[]; generatedPublishedTools: Tool[] };
let directoryBasePromise: Promise<DirectoryBase> | null = null;

function loadDirectoryBase(): Promise<DirectoryBase> {
  if (!directoryBasePromise) {
    directoryBasePromise = Promise.all([
      import("@/data/tools"),
      import("@/data/autopilotTools.generated.json"),
    ]).then(([catalog, generated]) => ({
      curatedTools: catalog.tools,
      generatedPublishedTools: (generated.default as PublishedRow[])
        .map(toTool)
        .filter((tool): tool is Tool => Boolean(tool)),
    })).catch(error => {
      directoryBasePromise = null;
      throw error;
    });
  }
  return directoryBasePromise;
}

const DIRECTORY_CACHE_TTL_MS = 60_000;

type PublishedCache = {
  tools: Tool[];
  fetchedAt: number;
};

let publishedCache: PublishedCache | null = null;
let publishedRequest: { version: number; promise: Promise<Tool[]> } | null = null;
let publishedCacheVersion = 0;
const directoryListeners = new Set<() => void>();

function getCachedPublishedTools() {
  return publishedCache?.tools ?? [];
}

function isPublishedCacheFresh() {
  return Boolean(publishedCache && Date.now() - publishedCache.fetchedAt < DIRECTORY_CACHE_TTL_MS);
}

/**
 * Shared across all hook instances: avoids duplicate Supabase reads when the
 * homepage, finder and other directory surfaces mount together.
 */
function loadPublishedTools(): Promise<Tool[]> {
  if (isPublishedCacheFresh()) return Promise.resolve(getCachedPublishedTools());
  if (publishedRequest?.version === publishedCacheVersion) return publishedRequest.promise;

  const requestVersion = publishedCacheVersion;
  const request = Promise.all([loadDirectoryBase(), import("@/lib/supabase")])
    .then(([base, { supabase }]) => {
      if (!supabase) return base.generatedPublishedTools;
      return supabase
        .from("ai_tool_discoveries")
        .select("id,name,slug,official_url,category,short_description,seo_title,seo_description,features,pricing_status,verified_at,published_at,source_url,source_evidence,quality_score")
        .eq("publication_status", "published")
        .eq("verification_status", "verified")
        .order("published_at", { ascending: false })
        .limit(500)
        .then(({ data, error }) => {
          if (error || !data) return base.generatedPublishedTools;
          const tools = [
            ...(data as PublishedRow[]).map(toTool).filter((tool): tool is Tool => Boolean(tool)),
            ...base.generatedPublishedTools,
          ];
          if (requestVersion === publishedCacheVersion) {
            publishedCache = { tools, fetchedAt: Date.now() };
          }
          return tools;
        });
    })
    .catch(async () => {
      try { return (await loadDirectoryBase()).generatedPublishedTools; }
      catch { return getCachedPublishedTools(); }
    })
    .finally(() => {
      if (publishedRequest?.promise === request) publishedRequest = null;
    });

  publishedRequest = { version: requestVersion, promise: request };
  return request;
}

/**
 * Call after a directory publication/update to refresh every mounted directory
 * surface immediately. A generation counter prevents an older in-flight read
 * from repopulating the cache after invalidation.
 */
export function invalidateDirectoryToolsCache() {
  publishedCacheVersion += 1;
  publishedCache = null;
  publishedRequest = null;
  directoryListeners.forEach(listener => listener());
}

export function useDirectoryTools() {
  const [published, setPublished] = useState<Tool[]>(getCachedPublishedTools);
  const [curatedTools, setCuratedTools] = useState<Tool[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const refresh = () => {
      // Keep the current list visible while a shared refresh is in flight.
      setPublished(getCachedPublishedTools());
      setLoading(!isPublishedCacheFresh());
      void loadDirectoryBase().then(({ curatedTools: catalogTools }) => {
        if (active) setCuratedTools(catalogTools);
      }).catch(() => {
        if (active) setLoading(false);
      });
      loadPublishedTools().then((tools) => {
        if (!active) return;
        setPublished(tools);
        setLoading(false);
      });
    };

    directoryListeners.add(refresh);
    refresh();

    return () => {
      active = false;
      directoryListeners.delete(refresh);
    };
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
  }, [published, curatedTools]);

  return { tools: directoryTools, loading };
}

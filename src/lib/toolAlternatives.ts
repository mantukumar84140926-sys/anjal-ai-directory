import type { Tool } from "@/types/tool";

export interface AlternativeMatch {
  tool: Tool;
  score: number;
  reasons: string[];
}

const genericPlatforms = new Set(["web", "browser"]);
const genericTags = new Set([
  "ai", "ai tool", "ai tools", "new ai tool", "artificial intelligence",
  "software", "tool", "tools", "productivity",
]);
const genericTerms = new Set([
  "about", "also", "after", "across", "all", "and", "any", "are", "based", "roadmap", "live", "limit", "kept", "three", "learn", "lines", "line", "read", "plus", "default",
  "been", "before", "between", "both", "build", "built", "but", "can", "check",
  "code", "coding", "content", "create", "created", "data", "docs",
  "documentation", "each", "every", "feature", "features", "file", "files",
  "first", "for", "from", "function", "functions", "github", "has", "have", "claude", "codex", "gemini",
  "into", "its", "just", "like", "local", "many", "more", "most", "name", "text", "version", "rules",
  "new", "not", "one", "open", "other", "page", "pages", "platform", "plus",
  "product", "products", "project", "projects", "prompt", "prompts", "read",
  "real", "same", "server", "servers", "service", "services", "software",
  "source", "support", "system", "systems", "task", "tasks", "than",
  "that", "the", "their", "them", "then", "there", "these", "they", "this",
  "through", "tool", "tools", "under", "use", "used", "user", "users",
  "using", "version", "website", "websites", "what", "when", "where", "which",
  "while", "with", "work", "working", "your", "agent", "agents", "api", "apis", "hosted", "new", "other", "real", "first", "every", "user", "users", "project", "projects", "service", "services", "source", "open", "platforms",
]);
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const capabilityTerms = (tool: Tool) => new Set(
  [tool.description, ...tool.features]
    .flatMap(value => normalize(value).split(/\s+/))
    .filter(term => term.length >= 4 && !genericTerms.has(term))
);

export function findAlternatives(source: Tool, catalog: Tool[], limit = 8): AlternativeMatch[] {
  const sourceCategories = new Set(source.categories.map(normalize).filter(Boolean));
  const sourceTags = new Set(source.tags.map(normalize).filter(tag => tag && !genericTags.has(tag)));
  const sourcePlatforms = new Set(source.platforms.map(normalize).filter(value => value && !genericPlatforms.has(value)));
  const sourceTerms = capabilityTerms(source);
  const sourceFeatures = new Set(source.features.map(normalize).filter(Boolean));

  return catalog
    .filter(candidate => candidate.id !== source.id)
    .map(candidate => {
      const sharedCategories = candidate.categories.filter(value => sourceCategories.has(normalize(value)));
      const sharedTags = candidate.tags.filter(value => {
        const tag = normalize(value);
        return tag && !genericTags.has(tag) && sourceTags.has(tag);
      });
      const sharedPlatforms = candidate.platforms.filter(value => {
        const platform = normalize(value);
        return platform && !genericPlatforms.has(platform) && sourcePlatforms.has(platform);
      });
      const sharedFeatures = candidate.features.filter(value => sourceFeatures.has(normalize(value)));
      const sharedTerms = [...capabilityTerms(candidate)].filter(term => sourceTerms.has(term));
      const sameKnownPricing = source.pricingType !== "Unknown" &&
        candidate.pricingType !== "Unknown" && source.pricingType === candidate.pricingType;

      // A broad category, generic platform, or pricing label alone is not enough.
      // Require at least three meaningful overlapping capability terms.
      if (sharedTerms.length < 3 && !sharedFeatures.length) return null;\n      if (!sharedCategories.length && !sharedFeatures.length) return null;

      const reasons: string[] = [];
      if (sharedCategories.length) reasons.push("Same category: " + sharedCategories.slice(0, 2).join(", "));
      if (sharedFeatures.length) reasons.push("Exact shared capabilities: " + sharedFeatures.slice(0, 2).join(", "));
      else reasons.push("Related capability terms: " + sharedTerms.slice(0, 4).join(", "));
      if (sharedTags.length) reasons.push("Shared tags: " + sharedTags.slice(0, 3).join(", "));
      if (sharedPlatforms.length) reasons.push("Same platform: " + sharedPlatforms.slice(0, 2).join(", "));
      if (sameKnownPricing) reasons.push("Same recorded pricing model");

      const score = sharedTerms.length * 5 + sharedFeatures.length * 8 +
        sharedCategories.length * 2 + sharedTags.length * 2 +
        sharedPlatforms.length + (sameKnownPricing ? 1 : 0);

      return { tool: candidate, score, reasons };
    })
    .filter((match): match is AlternativeMatch => Boolean(match && match.score > 0))
    .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
    .slice(0, Math.max(0, Math.min(50, limit)));
}

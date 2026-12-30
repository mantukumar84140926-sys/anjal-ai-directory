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
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function findAlternatives(source: Tool, catalog: Tool[], limit = 8): AlternativeMatch[] {
  const sourceCategories = new Set(source.categories.map(normalize).filter(Boolean));
  const sourceTags = new Set(source.tags.map(normalize).filter(tag => tag && !genericTags.has(tag)));
  const sourcePlatforms = new Set(source.platforms.map(normalize).filter(value => value && !genericPlatforms.has(value)));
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
      const sameKnownPricing = source.pricingType !== "Unknown" &&
        candidate.pricingType !== "Unknown" && source.pricingType === candidate.pricingType;

      // Pricing or generic tags alone are not enough to call a product an alternative.
      if (!sharedCategories.length && !sharedFeatures.length) return null;

      const reasons: string[] = [];
      if (sharedCategories.length) reasons.push("Same category: " + sharedCategories.slice(0, 2).join(", "));
      if (sharedFeatures.length) reasons.push("Shared capabilities: " + sharedFeatures.slice(0, 3).join(", "));
      if (sharedTags.length) reasons.push("Shared tags: " + sharedTags.slice(0, 3).join(", "));
      if (sharedPlatforms.length) reasons.push("Same platform: " + sharedPlatforms.slice(0, 2).join(", "));
      if (sameKnownPricing) reasons.push("Same recorded pricing model");

      const score = sharedCategories.length * 8 + sharedFeatures.length * 5 +
        sharedTags.length * 2 + sharedPlatforms.length + (sameKnownPricing ? 1 : 0);

      return { tool: candidate, score, reasons };
    })
    .filter((match): match is AlternativeMatch => Boolean(match && match.score > 0))
    .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
    .slice(0, Math.max(0, Math.min(50, limit)));
}

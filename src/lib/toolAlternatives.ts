import type { Tool } from "@/types/tool";

export interface AlternativeMatch {
  tool: Tool;
  score: number;
  reasons: string[];
}

const genericPlatforms = new Set(["web", "browser"]);

export function findAlternatives(source: Tool, catalog: Tool[], limit = 8): AlternativeMatch[] {
  return catalog
    .filter(candidate => candidate.id !== source.id)
    .map(candidate => {
      const reasons: string[] = [];
      const sharedCategories = candidate.categories.filter(value => source.categories.includes(value));
      const sharedTags = candidate.tags.filter(value => source.tags.includes(value));
      const sharedPlatforms = candidate.platforms.filter(value =>
        source.platforms.includes(value) && !genericPlatforms.has(value.toLowerCase())
      );
      const sourceFeatures = new Set(source.features.map(value => value.trim().toLowerCase()).filter(Boolean));
      const sharedFeatures = candidate.features.filter(value => sourceFeatures.has(value.trim().toLowerCase()));
      const sameKnownPricing = source.pricingType !== "Unknown" &&
        candidate.pricingType !== "Unknown" && source.pricingType === candidate.pricingType;

      if (sharedCategories.length) reasons.push("Same category: " + sharedCategories.join(", "));
      if (sharedFeatures.length) reasons.push("Shared capabilities: " + sharedFeatures.slice(0, 3).join(", "));
      if (sharedTags.length) reasons.push("Shared tags: " + sharedTags.slice(0, 3).join(", "));
      if (sharedPlatforms.length) reasons.push("Same platform: " + sharedPlatforms.join(", "));
      if (sameKnownPricing) reasons.push("Same recorded pricing model");

      const score = sharedCategories.length * 6 + sharedFeatures.length * 5 +
        sharedTags.length * 3 + sharedPlatforms.length * 2 + (sameKnownPricing ? 1 : 0);

      return { tool: candidate, score, reasons };
    })
    .filter(match => match.score > 0)
    .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
    .slice(0, limit);
}

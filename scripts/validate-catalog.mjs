import fs from "node:fs";
import path from "node:path";

const catalogDir = path.join(process.cwd(), "src", "data", "catalog");
const files = fs.readdirSync(catalogDir).filter((file) => file.endsWith(".ts")).sort();
const entries = [];

const fields = ["id", "name", "slug", "website", "category"];
const readStringField = (source, field) => {
  const match = new RegExp(`["']${field}["']\\s*:\\s*["']([^"']*)["']`).exec(source);
  return match?.[1];
};

for (const file of files) {
  const source = fs.readFileSync(path.join(catalogDir, file), "utf8");
  const objects = source.match(/\{[^{}]*\}/g) || [];

  for (const objectSource of objects) {
    const entry = Object.fromEntries(fields.map((field) => [field, readStringField(objectSource, field)]));
    if (fields.some((field) => entry[field] !== undefined)) {
      entries.push({ ...entry, file });
    }
  }
}

const normalizeName = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const normalizeWebsiteIdentity = (value) => {
  try {
    const url = new URL(value);
    const hostname = url.hostname.replace(/^www\./i, "").toLowerCase();
    const pathname = url.pathname.replace(/\/+$/, "").toLowerCase();
    return hostname + pathname;
  } catch {
    return "";
  }
};
const normalizeDomain = (value) => {
  try {
    return new URL(value).hostname.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
};

const errors = [];
const warnings = [];
const seen = {
  id: new Map(),
  slug: new Map(),
  name: new Map(),
  website: new Map(),
};
const domains = new Map();

function recordDuplicate(map, key, entry, label) {
  if (map.has(key)) {
    errors.push(`duplicate ${label}: ${key} (${map.get(key).name} in ${map.get(key).file}; ${entry.name} in ${entry.file})`);
  } else {
    map.set(key, entry);
  }
}

for (const entry of entries) {
  const missing = fields.filter((field) => !entry[field]?.trim());
  if (missing.length) {
    errors.push(`incomplete catalog entry in ${entry.file}: missing ${missing.join(", ")}`);
    continue;
  }

  recordDuplicate(seen.id, entry.id, entry, "id");
  recordDuplicate(seen.slug, entry.slug, entry, "slug");
  recordDuplicate(seen.name, normalizeName(entry.name), entry, "normalized name");

  let website;
  try {
    website = new URL(entry.website);
  } catch {
    errors.push(`invalid website URL: ${entry.name} (${entry.website})`);
    continue;
  }

  if (website.protocol !== "https:") {
    errors.push(`non-HTTPS website: ${entry.name} (${entry.website})`);
  }

  const websiteIdentity = normalizeWebsiteIdentity(entry.website);
  if (seen.website.has(websiteIdentity)) {
    const first = seen.website.get(websiteIdentity);
    warnings.push(`shared normalized website identity ${websiteIdentity}: ${first.name} [${first.file}] / ${entry.name} [${entry.file}] — review manually; not automatically treated as a duplicate`);
  } else {
    seen.website.set(websiteIdentity, entry);
  }

  const domain = normalizeDomain(entry.website);
  if (domains.has(domain)) {
    const first = domains.get(domain);
    const matches = [first, entry].map((item) => `${item.name} [${item.file}]`).join(" / ");
    warnings.push(`shared official domain ${domain}: ${matches} — review manually; this is not automatically treated as a duplicate`);
  } else {
    domains.set(domain, entry);
  }
}

console.log(`Catalog source entries: ${entries.length}`);
console.log(`Unique IDs: ${seen.id.size}`);
console.log(`Unique slugs: ${seen.slug.size}`);
console.log(`Unique normalized names: ${seen.name.size}`);
console.log(`Unique normalized website identities: ${seen.website.size}`);
console.log(`Unique normalized domains: ${domains.size}`);

if (seen.name.size !== 1000) {
  errors.push(`catalog must expose exactly 1,000 unique tool names; got ${seen.name.size}`);
}

if (warnings.length) {
  console.warn(`Catalog review warnings: ${warnings.length}`);
  for (const warning of warnings) console.warn(`- ${warning}`);
}

if (errors.length) {
  console.error(`Catalog validation failed with ${errors.length} issue(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log("Catalog validation passed.");

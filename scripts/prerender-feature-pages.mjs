import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const dist = path.join(root, "dist");
const templatePath = path.join(dist, "index.html");
const origin = (process.env.VITE_SITE_URL || "https://anjal-ai-directory.vercel.app").replace(/\/$/, "");
if (!fs.existsSync(templatePath)) throw new Error("dist/index.html missing; run after Vite build.");

const template = fs.readFileSync(templatePath, "utf8");
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const replaceHeadTag = (html, tag, attr, value, replacement) => {
  const marker = attr + '="' + value + '"';
  let firstStart = -1;
  let firstEnd = -1;
  let cursor = 0;
  while (true) {
    const start = html.indexOf("<" + tag, cursor);
    if (start < 0) break;
    const end = html.indexOf(">", start);
    if (end < 0) break;
    const current = html.slice(start, end + 1);
    if (current.includes(marker)) {
      if (firstStart < 0) {
        firstStart = start;
        firstEnd = end + 1;
        cursor = end + 1;
      } else {
        html = html.slice(0, start) + html.slice(end + 1);
        cursor = start;
      }
    } else cursor = end + 1;
  }
  return firstStart >= 0
    ? html.slice(0, firstStart) + replacement + html.slice(firstEnd)
    : html.replace("</head>", replacement + "</head>");
};

const featurePages = [
  {
    route: "/doctor",
    title: "AI Tool Doctor — Check Listing Evidence & Details | Anjal AI",
    description: "Review recorded evidence for AI tool listings, including homepage checks, detected capabilities and evidence completeness. Understand what has and has not been verified.",
    h1: "AI Tool Doctor: inspect listing evidence",
    intro: "AI Tool Doctor helps visitors understand the evidence recorded for an AI product listing. Instead of treating every directory entry as equally verified, the page separates listings with recorded checks from entries that only have a submitted or discovered link. It presents available evidence in context so visitors can decide what to investigate next.",
    sections: [
      ["What the evidence can show", "Depending on the listing, the directory may display the official homepage URL, the date of a recorded check, page metadata, detected capability phrases and the completeness of the available evidence. Missing information is shown as missing rather than filled with assumptions. Evidence can become outdated when a provider changes its website or product."],
      ["What a check does not prove", "An evidence check is not a hands-on product test, security audit, privacy certification, uptime guarantee or endorsement. A reachable homepage does not prove that every feature works, that a service is suitable for a particular workflow or that its current pricing is unchanged. Always verify important details directly with the provider."],
      ["How to use the result", "Open the official product website, compare the recorded capabilities with the task you need to complete, and review the provider's terms and privacy policy before sharing information. Treat incomplete or old evidence as a reason to investigate further, not as proof that a product is unsafe or low quality."],
      ["Explore related tools", "Use the AI Tool Finder to narrow the directory by task and recorded information. Compare up to three products using fields available in their listings, or browse the Daily AI Radar to discover recently published directory entries. The directory aims to make evidence and uncertainty visible rather than inventing a winner."]
    ]
  },
  {
    route: "/compare",
    title: "Compare AI Tools Side by Side | Anjal AI",
    description: "Compare up to three AI tools using recorded categories, pricing labels, platforms, capabilities, ratings and evidence. Missing information stays clearly marked.",
    h1: "Compare AI tools side by side",
    intro: "The Anjal AI Comparison Engine helps you evaluate a shortlist of up to three products using information already recorded in the directory. It brings relevant listing details into one view so you can spot differences, identify missing information and decide which provider websites deserve a closer look.",
    sections: [
      ["What you can compare", "Depending on the selected listings, comparison fields can include category, product description, pricing status, supported platforms, recorded capabilities, tags, user ratings and verification evidence. The availability of each field depends on the listing. The comparison does not create feature claims or fill gaps with guessed values."],
      ["How missing data is handled", "If a product has no recorded value for a field, the comparison labels it as not recorded or not verified. That is different from saying the product does not offer the feature. Check the provider's official documentation when a missing detail matters to your decision."],
      ["Choose based on your workflow", "Start with the task you need to complete, then compare the steps each product supports, the quality of its output on your own example, usage limits, export options, privacy terms and total cost. A higher rating or longer feature list does not automatically make a product the best fit."],
      ["Continue your research", "Use the AI Tool Finder to discover alternatives by task, open individual tool profiles for context, and review the Trust & Evidence Score to understand the evidence available for each listing. Anjal AI is a discovery resource; third-party products and their current features are controlled by their providers."]
    ]
  },
  {
    route: "/radar",
    title: "Daily AI Radar — Recently Published AI Tools | Anjal AI",
    description: "Discover recently published AI tool listings on Anjal AI. Filter the directory's dated entries and review whether supporting evidence is available.",
    h1: "Daily AI Radar: discover new directory listings",
    intro: "Daily AI Radar surfaces AI tool listings that have recently been published in the Anjal AI directory. Its dates describe when a listing was published by Anjal AI, not necessarily when the provider launched the product. This distinction helps visitors understand what the timeline actually represents.",
    sections: [
      ["Browse recent additions", "Use the available time filters to review recent directory publications or broaden the view to all dated entries. Listings are ordered using their recorded publication timestamp. Entries without a reliable date are not assigned an invented launch date or placed into a misleading chronology."],
      ["Review evidence before choosing", "A recently published listing is a discovery lead, not a recommendation or quality certification. Check whether the entry has recorded verification evidence, open the official website, and confirm the product's current features, supported platforms, usage limits and pricing with the provider."],
      ["Why the timeline matters", "AI products and their websites change frequently. A publication timeline can help visitors notice newly added directory entries, revisit products that were not previously known to them and explore categories where new options are appearing. It should not be interpreted as a ranking of product quality or popularity."],
      ["Find and compare products", "After discovering a listing, use the AI Tool Finder to narrow options by task, compare relevant products side by side, and inspect the Trust & Evidence Score for the recorded evidence behind a listing. Keep your own workflow, budget and privacy requirements central to the decision."]
    ]
  },
  {
    route: "/trust",
    title: "AI Tool Trust & Evidence Score — Methodology | Anjal AI",
    description: "Understand Anjal AI's six-part evidence completeness score for tool listings, its weighting and its limits. It is not a security or product-quality certification.",
    h1: "Trust & Evidence Score: understand the signals",
    intro: "Anjal AI's Trust & Evidence Score summarizes how much basic listing evidence has been recorded for a product. It is designed to make the available evidence easier to inspect, not to declare that one AI product is universally trustworthy or better than another.",
    sections: [
      ["Six recorded evidence signals", "The current methodology considers HTTPS website availability, reachable homepage status, description completeness, AI relevance, product identity matching and source evidence. Each signal contributes a defined portion of the overall evidence score. A missing signal reduces evidence completeness; it does not automatically mean the product itself is poor."],
      ["How to interpret a score", "A higher score means more of the defined listing evidence checks are present. It does not measure model accuracy, customer support, uptime, cybersecurity, data protection, legal compliance, commercial suitability or hands-on feature performance. Evidence may also become stale when a provider changes its website or product."],
      ["Check the underlying information", "Review the recorded breakdown and date where available. Open the provider's official website and documentation to verify capabilities, pricing, supported regions, terms and privacy practices. If a field is marked not recorded, treat it as an unanswered question rather than assuming a positive or negative result."],
      ["Use the score with other tools", "Combine evidence review with your own task-based testing. The AI Tool Doctor presents listing-level evidence, the Comparison Engine shows recorded differences between products, and the AI Tool Finder helps build a shortlist. Anjal AI does not certify or endorse third-party services."]
    ]
  },
  {
    route: "/account",
    title: "My AI Account & Saved Tools | Anjal AI",
    description: "Manage your Anjal AI profile, saved AI tools and preferred categories.",
    h1: "My AI account",
    robots: "noindex,follow",
    intro: "Sign in to manage your saved AI tools and directory preferences. Account information and saved items are private to your signed-in account.",
    sections: [
      ["Your saved tools", "Keep a personal shortlist of AI products you want to revisit. Saved items are associated with your account and are not public recommendations."],
      ["Your preferences", "Choose categories that reflect the tasks you care about. Recommendations use the interests you select and the directory information available at the time."],
      ["Account access", "Use the sign-in option provided on this page. If sign-in does not complete, check the configured identity provider and return URL with the account administrator."]
    ]
  }
];

const replaceRootContent = (html, body) => {
  const rootStart = html.indexOf('<div id="root">');
  if (rootStart < 0) throw new Error("React root element was not found.");
  const contentStart = rootStart + '<div id="root">'.length;
  const divTags = /<\\/?div\\b[^>]*>/gi;
  divTags.lastIndex = contentStart;
  let depth = 1;
  let match;
  while ((match = divTags.exec(html))) {
    if (match[0].startsWith("</")) depth--;
    else if (!match[0].endsWith("/>")) depth++;
    if (depth === 0) {
      return html.slice(0, contentStart) + body + html.slice(divTags.lastIndex);
    }
  }
  throw new Error("React root closing tag could not be located.");
};

const renderPage = page => {
  const canonical = origin + page.route;
  const sections = page.sections.map(([heading, body]) => "<section><h2>" + escapeHtml(heading) + "</h2><p>" + escapeHtml(body) + "</p></section>").join("");
  const body = "<main><nav><a href=\"/\">Anjal AI</a> / <strong>" + escapeHtml(page.h1) + "</strong></nav><h1>" + escapeHtml(page.h1) + "</h1><p>" + escapeHtml(page.intro) + "</p>" + sections + "<p><a href=\"/finder\">AI Tool Finder</a> · <a href=\"/compare\">Compare AI tools</a> · <a href=\"/doctor\">AI Tool Doctor</a> · <a href=\"/radar\">Daily AI Radar</a> · <a href=\"/trust\">Trust &amp; Evidence Score</a></p></main>";
  let html = template;
  html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, "<title>" + escapeHtml(page.title) + "</title>");
  const robots = page.robots || "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1";
  const tags = [
    ["meta", "name", "description", "<meta name=\"description\" content=\"" + escapeHtml(page.description) + "\">"],
    ["meta", "name", "robots", "<meta name=\"robots\" content=\"" + escapeHtml(robots) + "\">"],
    ["link", "rel", "canonical", "<link rel=\"canonical\" href=\"" + escapeHtml(canonical) + "\">"],
    ["meta", "property", "og:title", "<meta property=\"og:title\" content=\"" + escapeHtml(page.title) + "\">"],
    ["meta", "property", "og:description", "<meta property=\"og:description\" content=\"" + escapeHtml(page.description) + "\">"],
    ["meta", "property", "og:url", "<meta property=\"og:url\" content=\"" + escapeHtml(canonical) + "\">"],
    ["meta", "name", "twitter:title", "<meta name=\"twitter:title\" content=\"" + escapeHtml(page.title) + "\">"],
    ["meta", "name", "twitter:description", "<meta name=\"twitter:description\" content=\"" + escapeHtml(page.description) + "\">"]
  ];
  for (const [tag, attr, value, replacement] of tags) html = replaceHeadTag(html, tag, attr, value, replacement);
  const canonicalTags = html.match(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/gi) || [];
  const descTags = html.match(/<meta\b(?=[^>]*\bname=["']description["'])[^>]*>/gi) || [];
  const robotTags = html.match(/<meta\b(?=[^>]*\bname=["']robots["'])[^>]*>/gi) || [];
  if (canonicalTags.length !== 1 || !canonicalTags[0].includes("href=\"" + canonical + "\"")) throw new Error("Invalid canonical for " + page.route);
  if (descTags.length !== 1 || !descTags[0].includes("content=\"" + escapeHtml(page.description) + "\"")) throw new Error("Invalid description for " + page.route);
  if (robotTags.length !== 1 || !robotTags[0].includes("content=\"" + robots + "\"")) throw new Error("Invalid robots for " + page.route);
  html = replaceRootContent(html, body);
  const output = path.join(dist, ...page.route.slice(1).split("/"), "index.html");
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, html);
  const words = body.replace(/<[^>]+>/g, " ").trim().split(/\s+/).length;
  if (!page.robots && words < 180) throw new Error("Indexable feature page is too thin: " + page.route + " (" + words + " words)");
  console.log("Prerendered " + page.route + " (" + words + " words, " + (page.robots || "indexable") + ")");
};

for (const page of featurePages) renderPage(page);

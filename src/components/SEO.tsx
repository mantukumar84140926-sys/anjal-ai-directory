import { useEffect } from "react";
import seoOverrides from "../data/seoOverrides.json";

type SEOProps = { title: string; description: string; canonical?: string; noindex?: boolean; jsonLd?: Record<string, unknown> };
type SEOOverride = { title?: string; description?: string };
const overrides = seoOverrides as Record<string, SEOOverride>;

const SITE_URL = (import.meta.env.VITE_SITE_URL || "https://anjal-ai-directory.vercel.app").replace(/\/$/, "");

function stableCanonical(input?: string) {
  if (!input) return `${SITE_URL}${window.location.pathname}`;
  try {
    const url = new URL(input, window.location.origin);
    return `${SITE_URL}${url.pathname.replace(/\/$/, "") || "/"}`;
  } catch {
    return `${SITE_URL}${window.location.pathname}`;
  }
}

export function SEO({ title, description, canonical, noindex = false, jsonLd }: SEOProps) {
  const route = window.location.pathname.replace(/\/+$/, "") || "/";
  const override = overrides[route];
  const effectiveTitle = override?.title || title;
  const effectiveDescription = override?.description || description;

  useEffect(() => {
    const canonicalUrl = stableCanonical(canonical);
    document.title = effectiveTitle;
    const setMeta = (name: string, content: string, attr = "name") => {
      let el = document.head.querySelector(`meta[${attr}="${name}"]`) as HTMLMetaElement | null;
      if (!el) { el = document.createElement("meta"); el.setAttribute(attr, name); document.head.appendChild(el); }
      el.content = content;
    };
    setMeta("description", effectiveDescription);
    setMeta("robots", noindex ? "noindex,follow" : "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1");
    setMeta("og:title", effectiveTitle, "property");
    setMeta("og:description", effectiveDescription, "property");
    setMeta("og:type", "website", "property");
    setMeta("og:site_name", "Anjal AI", "property");
    setMeta("og:locale", "en_GB", "property");
    setMeta("application-name", "Anjal AI");
    setMeta("author", "Anjal AI");
    setMeta("og:url", canonicalUrl, "property");
    setMeta("twitter:card", "summary", "name");
    setMeta("twitter:title", effectiveTitle, "name");
    setMeta("twitter:description", effectiveDescription, "name");
    let link = document.head.querySelector("link[rel=canonical]") as HTMLLinkElement | null;
    if (!link) { link = document.createElement("link"); link.rel = "canonical"; document.head.appendChild(link); }
    link.href = canonicalUrl;
    let script = document.getElementById("anjal-jsonld") as HTMLScriptElement | null;
    if (jsonLd) {
      document.head.querySelectorAll('script[type="application/ld+json"]:not(#anjal-jsonld)').forEach(node => node.remove());
      if (!script) { script = document.createElement("script"); script.id = "anjal-jsonld"; script.type = "application/ld+json"; document.head.appendChild(script); }
      script.textContent = JSON.stringify(jsonLd);
    } else if (script) script.remove();
    return () => { document.getElementById("anjal-jsonld")?.remove(); };
  }, [effectiveTitle, effectiveDescription, canonical, noindex, jsonLd]);
  return null;
}

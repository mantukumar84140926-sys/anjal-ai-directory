import { supabase } from "./supabase";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export async function track(event: string, toolSlug?: string, metadata: Record<string, unknown> = {}) {
  if (!supabase) return;
  try {
    await supabase.from("tool_events").insert({
      event,
      tool_slug: toolSlug || null,
      path: window.location.pathname,
      referrer: document.referrer || null,
      metadata,
    });
  } catch {
    // Analytics must never block the user experience.
  }
}

export function trackPageView() {
  // GA4 is initialized in index.html; send one page_view for each SPA route.
  window.gtag?.("event", "page_view", {
    page_title: document.title,
    page_location: window.location.href,
    page_path: window.location.pathname + window.location.search,
  });
  void track("page_view");
}
export function trackToolView(slug: string) {
  window.gtag?.("event", "view_item", { item_id: slug, item_name: slug });
  void track("tool_view", slug);
}
export function trackToolClick(slug: string) {
  window.gtag?.("event", "select_content", { content_type: "ai_tool", item_id: slug });
  void track("tool_click", slug);
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export async function track(event: string, toolSlug?: string, metadata: Record<string, unknown> = {}) {
  try {
    const { supabase } = await import("./supabase");
    if (!supabase) return;
    const referrerOrigin = document.referrer ? new URL(document.referrer).origin : null;
    await supabase.from("tool_events").insert({
      event_type: event,
      tool_slug: toolSlug || null,
      metadata: {
        ...metadata,
        path: window.location.pathname,
        referrer: referrerOrigin,
      },
    });
  } catch {
    // Analytics must never block the user experience.
  }
}

let lastTrackedPagePath = "";

export function trackPageView() {
  const pagePath = `${window.location.pathname}${window.location.search}`;
  if (lastTrackedPagePath === pagePath) return;
  lastTrackedPagePath = pagePath;

  if (typeof window.gtag === "function") {
    window.gtag("event", "page_view", {
      page_title: document.title,
      page_location: window.location.href,
      page_path: pagePath,
    });
  }
  const sendDatabaseEvent = () => { void track("page_view"); };
  const idleWindow = window as Window & {
    requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  };
  if (typeof idleWindow.requestIdleCallback === "function") {
    idleWindow.requestIdleCallback(sendDatabaseEvent, { timeout: 2500 });
  } else {
    window.setTimeout(sendDatabaseEvent, 300);
  }
}

export function trackToolView(slug: string) {
  if (typeof window.gtag === "function") window.gtag("event", "view_item", { item_id: slug, item_category: "AI tool" });
  void track("tool_view", slug);
}

export function trackToolClick(slug: string) {
  if (typeof window.gtag === "function") window.gtag("event", "select_content", { content_type: "AI tool", item_id: slug });
  void track("tool_click", slug);
}

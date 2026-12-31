-- Internal SEO/GSC state is accessed only by server-side functions using service_role.
-- RLS remains enabled; remove broad browser table privileges as defense in depth.
REVOKE ALL ON TABLE
  public.gsc_search_analytics_daily,
  public.gsc_url_inspection_cursor,
  public.gsc_url_inspection_status,
  public.seo_autopilot_daily_reports,
  public.seo_autopilot_recommendations,
  public.seo_competitor_pages,
  public.seo_competitor_sources,
  public.seo_content_change_proposals,
  public.seo_internal_link_proposals,
  public.seo_release_backups,
  public.seo_sitemap_submission_log
FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE
  public.gsc_search_analytics_daily,
  public.gsc_url_inspection_cursor,
  public.gsc_url_inspection_status,
  public.seo_autopilot_daily_reports,
  public.seo_autopilot_recommendations,
  public.seo_competitor_pages,
  public.seo_competitor_sources,
  public.seo_content_change_proposals,
  public.seo_internal_link_proposals,
  public.seo_release_backups,
  public.seo_sitemap_submission_log
TO service_role;


-- pg_net exposes server-side outbound HTTP request functions. The live project
-- currently grants anon/authenticated schema USAGE and EXECUTE on
-- net.http_get/http_post. The net schema's PostgREST exposure could not be
-- confirmed from project settings, so direct API reachability is unproven;
-- remove these unnecessary browser grants as least-privilege hardening.
-- No browser-side callers were found; scheduled jobs run as postgres.
REVOKE USAGE ON SCHEMA net FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA net FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA net TO service_role, postgres, supabase_functions_admin;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA net TO service_role, postgres, supabase_functions_admin;

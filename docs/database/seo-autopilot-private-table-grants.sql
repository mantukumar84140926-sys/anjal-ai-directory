-- Proposed defense-in-depth hardening for internal SEO/GSC tables.
-- RLS remains enabled with no client policies. These tables are accessed by
-- server-side Edge Functions using SUPABASE_SERVICE_ROLE_KEY.
-- Apply only after review; this file is a proposal, not a live migration.

revoke all on table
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
from anon, authenticated;

grant all on table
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
to service_role;

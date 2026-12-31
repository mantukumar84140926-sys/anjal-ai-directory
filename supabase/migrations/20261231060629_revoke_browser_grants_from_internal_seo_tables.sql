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

-- Note: pg_net schema/functions are owned by Supabase's supabase_admin role.
-- The connected migration role cannot revoke that owner's ACL grants. The
-- remaining pg_net ACL requires a platform-owner action; no change is claimed here.

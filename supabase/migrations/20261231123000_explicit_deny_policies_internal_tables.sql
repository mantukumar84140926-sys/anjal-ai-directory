DROP POLICY IF EXISTS deny_browser_access ON public.push_subscription_rate_limits;
CREATE POLICY deny_browser_access
  ON public.push_subscription_rate_limits
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

-- These are backend-only state tables. Explicit deny policies document the
-- intended browser boundary and make the RLS posture visible to security audits.
DROP POLICY IF EXISTS deny_browser_access ON public.ai_tool_publish_notification_outbox;
CREATE POLICY deny_browser_access
  ON public.ai_tool_publish_notification_outbox
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.gsc_search_analytics_daily;
CREATE POLICY deny_browser_access
  ON public.gsc_search_analytics_daily
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.gsc_url_inspection_cursor;
CREATE POLICY deny_browser_access
  ON public.gsc_url_inspection_cursor
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.gsc_url_inspection_status;
CREATE POLICY deny_browser_access
  ON public.gsc_url_inspection_status
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.seo_autopilot_daily_reports;
CREATE POLICY deny_browser_access
  ON public.seo_autopilot_daily_reports
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.seo_autopilot_issues;
CREATE POLICY deny_browser_access
  ON public.seo_autopilot_issues
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.seo_autopilot_recommendations;
CREATE POLICY deny_browser_access
  ON public.seo_autopilot_recommendations
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.seo_autopilot_runs;
CREATE POLICY deny_browser_access
  ON public.seo_autopilot_runs
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.seo_competitor_pages;
CREATE POLICY deny_browser_access
  ON public.seo_competitor_pages
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.seo_competitor_sources;
CREATE POLICY deny_browser_access
  ON public.seo_competitor_sources
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.seo_content_change_proposals;
CREATE POLICY deny_browser_access
  ON public.seo_content_change_proposals
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.seo_internal_link_proposals;
CREATE POLICY deny_browser_access
  ON public.seo_internal_link_proposals
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.seo_release_backups;
CREATE POLICY deny_browser_access
  ON public.seo_release_backups
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS deny_browser_access ON public.seo_sitemap_submission_log;
CREATE POLICY deny_browser_access
  ON public.seo_sitemap_submission_log
  FOR ALL TO anon, authenticated
  USING (false)
  WITH CHECK (false);


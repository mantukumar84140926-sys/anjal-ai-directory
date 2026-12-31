-- Stop future postgres-owned public objects from inheriting broad browser
-- privileges. New app tables/functions must receive explicit least-privilege
-- grants in their own migrations.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;

-- Remove broad default/browser grants and regrant only what the current
-- public application paths require. RLS remains the row-level boundary.
REVOKE ALL ON TABLE
  public.ai_tool_discoveries,
  public.tool_events,
  public.tool_submissions,
  public.tool_claims,
  public.tool_favorites,
  public.tool_reviews,
  public.user_preferences
FROM PUBLIC, anon, authenticated;

-- Public directory: only published discoveries are visible through RLS.
GRANT SELECT ON TABLE public.ai_tool_discoveries TO anon, authenticated;

-- Public forms and analytics: insert only; no browser reads, edits, deletes,
-- references, triggers, or truncation.
GRANT INSERT ON TABLE
  public.tool_events,
  public.tool_submissions,
  public.tool_claims
TO anon, authenticated;

-- Signed-in users may manage only their own favorites; RLS enforces ownership.
GRANT SELECT, INSERT, DELETE ON TABLE public.tool_favorites TO authenticated;

-- Reviews are readable when approved (or by their author); users can only
-- create/edit/delete their own pending review according to existing policies.
GRANT SELECT ON TABLE public.tool_reviews TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.tool_reviews TO authenticated;

-- Private preferences are available only to the signed-in owner.
GRANT SELECT, INSERT, UPDATE ON TABLE public.user_preferences TO authenticated;

-- Restrict anonymous writes to the exact public form and analytics payloads
-- used by the current site. Service-role workers continue to bypass RLS.
DROP POLICY IF EXISTS tool_events_insert ON public.tool_events;
DROP POLICY IF EXISTS public_insert_tool_events ON public.tool_events;
CREATE POLICY tool_events_insert
  ON public.tool_events
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    event_type IN ('page_view', 'tool_view', 'tool_click')
    AND (tool_slug IS NULL OR char_length(tool_slug) <= 120)
    AND jsonb_typeof(metadata) = 'object'
    AND pg_column_size(metadata) <= 4096
  );

DROP POLICY IF EXISTS tool_submissions_insert ON public.tool_submissions;
DROP POLICY IF EXISTS public_insert_tool_submissions ON public.tool_submissions;
CREATE POLICY tool_submissions_insert
  ON public.tool_submissions
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    status = 'pending'
    AND char_length(name) BETWEEN 1 AND 120
    AND char_length(website) BETWEEN 1 AND 2048
    AND char_length(category) BETWEEN 1 AND 80
    AND char_length(description) BETWEEN 1 AND 2000
    AND (email IS NULL OR char_length(email) <= 254)
  );

DROP POLICY IF EXISTS tool_claims_insert ON public.tool_claims;
DROP POLICY IF EXISTS public_insert_tool_claims ON public.tool_claims;
CREATE POLICY tool_claims_insert
  ON public.tool_claims
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    status = 'pending'
    AND char_length(tool_slug) BETWEEN 1 AND 120
    AND char_length(name) BETWEEN 1 AND 120
    AND char_length(email) BETWEEN 3 AND 254
    AND (role IS NULL OR char_length(role) <= 120)
    AND (message IS NULL OR char_length(message) <= 2000)
  );

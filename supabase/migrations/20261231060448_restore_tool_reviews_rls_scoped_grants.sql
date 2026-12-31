-- Restore the minimum PostgREST privileges required by the existing review UI.
-- Row-level security remains the authorization boundary: anon can only read
-- approved reviews; authenticated users can read approved reviews and their
-- own rows, and can only insert/update/delete their own pending review.
GRANT SELECT ON TABLE public.tool_reviews TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.tool_reviews TO authenticated;

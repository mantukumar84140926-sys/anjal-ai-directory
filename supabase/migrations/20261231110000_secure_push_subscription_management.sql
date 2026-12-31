-- Protect push subscription management with a browser-held capability token.
-- Only a SHA-256 hash is stored; the raw token remains in the subscriber's browser.
ALTER TABLE public.push_subscriptions
  ADD COLUMN IF NOT EXISTS management_token_hash text;

DO $
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'push_subscriptions_management_token_hash_format'
      AND conrelid = 'public.push_subscriptions'::regclass
  ) THEN
    ALTER TABLE public.push_subscriptions
      ADD CONSTRAINT push_subscriptions_management_token_hash_format
      CHECK (management_token_hash IS NULL OR management_token_hash ~ '^[0-9a-f]{64}
  key_hash text NOT NULL CHECK (key_hash ~ '^[0-9a-f]{64}
  PRIMARY KEY (key_hash, action)
);
CREATE INDEX IF NOT EXISTS push_subscription_rate_limits_window_idx
  ON public.push_subscription_rate_limits (window_started_at);

-- Existing browser subscriptions have no capability token and therefore
-- cannot be safely managed by the new status/unsubscribe API. Disable them
-- until each browser removes the old subscription and explicitly resubscribes.
UPDATE public.push_subscriptions
SET enabled = false, updated_at = now()
WHERE management_token_hash IS NULL AND enabled = true;

ALTER TABLE public.push_subscription_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_subscription_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscription_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_push_subscription_rate_limit(
  p_key_hash text,
  p_action text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_count integer;
  v_limit integer;
BEGIN
  IF p_key_hash IS NULL OR p_key_hash !~ '^[0-9a-f]{64}
    RETURN false;
  END IF;
  -- Keep the abuse-control table bounded without requiring a separate
  -- scheduled cleanup job. The index above makes expiry pruning inexpensive.
  DELETE FROM public.push_subscription_rate_limits
  WHERE window_started_at < now() - interval '1 day';

  v_limit := CASE p_action
    WHEN 'config' THEN 30
    WHEN 'status' THEN 30
    ELSE 8
  END;
  INSERT INTO public.push_subscription_rate_limits(key_hash, action, window_started_at, request_count)
  VALUES (p_key_hash, p_action, now(), 1)
  ON CONFLICT (key_hash, action) DO UPDATE
    SET request_count = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN 1
          ELSE public.push_subscription_rate_limits.request_count + 1
        END,
        window_started_at = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN now()
          ELSE public.push_subscription_rate_limits.window_started_at
        END
  RETURNING request_count INTO v_count;
  RETURN v_count <= v_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_push_subscription_rate_limit(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_push_subscription_rate_limit(text, text) TO service_role;
);
  END IF;
END
$;

CREATE TABLE IF NOT EXISTS public.push_subscription_rate_limits (
  key_hash text NOT NULL,
  action text NOT NULL,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (key_hash, action)
);
CREATE INDEX IF NOT EXISTS push_subscription_rate_limits_window_idx
  ON public.push_subscription_rate_limits (window_started_at);

-- Existing browser subscriptions have no capability token and therefore
-- cannot be safely managed by the new status/unsubscribe API. Disable them
-- until each browser removes the old subscription and explicitly resubscribes.
UPDATE public.push_subscriptions
SET enabled = false, updated_at = now()
WHERE management_token_hash IS NULL AND enabled = true;

ALTER TABLE public.push_subscription_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_subscription_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscription_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_push_subscription_rate_limit(
  p_key_hash text,
  p_action text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_count integer;
  v_limit integer;
BEGIN
  IF p_key_hash IS NULL OR length(p_key_hash) <> 64 OR p_action NOT IN ('config', 'status', 'subscribe', 'unsubscribe') THEN
    RETURN false;
  END IF;
  -- Keep the abuse-control table bounded without requiring a separate
  -- scheduled cleanup job. The index above makes expiry pruning inexpensive.
  DELETE FROM public.push_subscription_rate_limits
  WHERE window_started_at < now() - interval '1 day';

  v_limit := CASE p_action
    WHEN 'config' THEN 30
    WHEN 'status' THEN 30
    ELSE 8
  END;
  INSERT INTO public.push_subscription_rate_limits(key_hash, action, window_started_at, request_count)
  VALUES (p_key_hash, p_action, now(), 1)
  ON CONFLICT (key_hash, action) DO UPDATE
    SET request_count = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN 1
          ELSE public.push_subscription_rate_limits.request_count + 1
        END,
        window_started_at = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN now()
          ELSE public.push_subscription_rate_limits.window_started_at
        END
  RETURNING request_count INTO v_count;
  RETURN v_count <= v_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_push_subscription_rate_limit(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_push_subscription_rate_limit(text, text) TO service_role;
),
  action text NOT NULL CHECK (action IN ('config', 'status', 'subscribe', 'unsubscribe')),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1 CHECK (request_count > 0),
  PRIMARY KEY (key_hash, action)
);
CREATE INDEX IF NOT EXISTS push_subscription_rate_limits_window_idx
  ON public.push_subscription_rate_limits (window_started_at);

-- Existing browser subscriptions have no capability token and therefore
-- cannot be safely managed by the new status/unsubscribe API. Disable them
-- until each browser removes the old subscription and explicitly resubscribes.
UPDATE public.push_subscriptions
SET enabled = false, updated_at = now()
WHERE management_token_hash IS NULL AND enabled = true;

ALTER TABLE public.push_subscription_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_subscription_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscription_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_push_subscription_rate_limit(
  p_key_hash text,
  p_action text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_count integer;
  v_limit integer;
BEGIN
  IF p_key_hash IS NULL OR length(p_key_hash) <> 64 OR p_action NOT IN ('config', 'status', 'subscribe', 'unsubscribe') THEN
    RETURN false;
  END IF;
  -- Keep the abuse-control table bounded without requiring a separate
  -- scheduled cleanup job. The index above makes expiry pruning inexpensive.
  DELETE FROM public.push_subscription_rate_limits
  WHERE window_started_at < now() - interval '1 day';

  v_limit := CASE p_action
    WHEN 'config' THEN 30
    WHEN 'status' THEN 30
    ELSE 8
  END;
  INSERT INTO public.push_subscription_rate_limits(key_hash, action, window_started_at, request_count)
  VALUES (p_key_hash, p_action, now(), 1)
  ON CONFLICT (key_hash, action) DO UPDATE
    SET request_count = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN 1
          ELSE public.push_subscription_rate_limits.request_count + 1
        END,
        window_started_at = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN now()
          ELSE public.push_subscription_rate_limits.window_started_at
        END
  RETURNING request_count INTO v_count;
  RETURN v_count <= v_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_push_subscription_rate_limit(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_push_subscription_rate_limit(text, text) TO service_role;
);
  END IF;
END
$;

CREATE TABLE IF NOT EXISTS public.push_subscription_rate_limits (
  key_hash text NOT NULL,
  action text NOT NULL,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (key_hash, action)
);
CREATE INDEX IF NOT EXISTS push_subscription_rate_limits_window_idx
  ON public.push_subscription_rate_limits (window_started_at);

-- Existing browser subscriptions have no capability token and therefore
-- cannot be safely managed by the new status/unsubscribe API. Disable them
-- until each browser removes the old subscription and explicitly resubscribes.
UPDATE public.push_subscriptions
SET enabled = false, updated_at = now()
WHERE management_token_hash IS NULL AND enabled = true;

ALTER TABLE public.push_subscription_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_subscription_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscription_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_push_subscription_rate_limit(
  p_key_hash text,
  p_action text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_count integer;
  v_limit integer;
BEGIN
  IF p_key_hash IS NULL OR length(p_key_hash) <> 64 OR p_action NOT IN ('config', 'status', 'subscribe', 'unsubscribe') THEN
    RETURN false;
  END IF;
  -- Keep the abuse-control table bounded without requiring a separate
  -- scheduled cleanup job. The index above makes expiry pruning inexpensive.
  DELETE FROM public.push_subscription_rate_limits
  WHERE window_started_at < now() - interval '1 day';

  v_limit := CASE p_action
    WHEN 'config' THEN 30
    WHEN 'status' THEN 30
    ELSE 8
  END;
  INSERT INTO public.push_subscription_rate_limits(key_hash, action, window_started_at, request_count)
  VALUES (p_key_hash, p_action, now(), 1)
  ON CONFLICT (key_hash, action) DO UPDATE
    SET request_count = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN 1
          ELSE public.push_subscription_rate_limits.request_count + 1
        END,
        window_started_at = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN now()
          ELSE public.push_subscription_rate_limits.window_started_at
        END
  RETURNING request_count INTO v_count;
  RETURN v_count <= v_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_push_subscription_rate_limit(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_push_subscription_rate_limit(text, text) TO service_role;
 OR p_action IS NULL OR p_action NOT IN ('config', 'status', 'subscribe', 'unsubscribe') THEN
    RETURN false;
  END IF;
  -- Keep the abuse-control table bounded without requiring a separate
  -- scheduled cleanup job. The index above makes expiry pruning inexpensive.
  DELETE FROM public.push_subscription_rate_limits
  WHERE window_started_at < now() - interval '1 day';

  v_limit := CASE p_action
    WHEN 'config' THEN 30
    WHEN 'status' THEN 30
    ELSE 8
  END;
  INSERT INTO public.push_subscription_rate_limits(key_hash, action, window_started_at, request_count)
  VALUES (p_key_hash, p_action, now(), 1)
  ON CONFLICT (key_hash, action) DO UPDATE
    SET request_count = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN 1
          ELSE public.push_subscription_rate_limits.request_count + 1
        END,
        window_started_at = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN now()
          ELSE public.push_subscription_rate_limits.window_started_at
        END
  RETURNING request_count INTO v_count;
  RETURN v_count <= v_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_push_subscription_rate_limit(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_push_subscription_rate_limit(text, text) TO service_role;
);
  END IF;
END
$;

CREATE TABLE IF NOT EXISTS public.push_subscription_rate_limits (
  key_hash text NOT NULL,
  action text NOT NULL,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (key_hash, action)
);
CREATE INDEX IF NOT EXISTS push_subscription_rate_limits_window_idx
  ON public.push_subscription_rate_limits (window_started_at);

-- Existing browser subscriptions have no capability token and therefore
-- cannot be safely managed by the new status/unsubscribe API. Disable them
-- until each browser removes the old subscription and explicitly resubscribes.
UPDATE public.push_subscriptions
SET enabled = false, updated_at = now()
WHERE management_token_hash IS NULL AND enabled = true;

ALTER TABLE public.push_subscription_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_subscription_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscription_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_push_subscription_rate_limit(
  p_key_hash text,
  p_action text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_count integer;
  v_limit integer;
BEGIN
  IF p_key_hash IS NULL OR length(p_key_hash) <> 64 OR p_action NOT IN ('config', 'status', 'subscribe', 'unsubscribe') THEN
    RETURN false;
  END IF;
  -- Keep the abuse-control table bounded without requiring a separate
  -- scheduled cleanup job. The index above makes expiry pruning inexpensive.
  DELETE FROM public.push_subscription_rate_limits
  WHERE window_started_at < now() - interval '1 day';

  v_limit := CASE p_action
    WHEN 'config' THEN 30
    WHEN 'status' THEN 30
    ELSE 8
  END;
  INSERT INTO public.push_subscription_rate_limits(key_hash, action, window_started_at, request_count)
  VALUES (p_key_hash, p_action, now(), 1)
  ON CONFLICT (key_hash, action) DO UPDATE
    SET request_count = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN 1
          ELSE public.push_subscription_rate_limits.request_count + 1
        END,
        window_started_at = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN now()
          ELSE public.push_subscription_rate_limits.window_started_at
        END
  RETURNING request_count INTO v_count;
  RETURN v_count <= v_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_push_subscription_rate_limit(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_push_subscription_rate_limit(text, text) TO service_role;
),
  action text NOT NULL CHECK (action IN ('config', 'status', 'subscribe', 'unsubscribe')),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1 CHECK (request_count > 0),
  PRIMARY KEY (key_hash, action)
);
CREATE INDEX IF NOT EXISTS push_subscription_rate_limits_window_idx
  ON public.push_subscription_rate_limits (window_started_at);

-- Existing browser subscriptions have no capability token and therefore
-- cannot be safely managed by the new status/unsubscribe API. Disable them
-- until each browser removes the old subscription and explicitly resubscribes.
UPDATE public.push_subscriptions
SET enabled = false, updated_at = now()
WHERE management_token_hash IS NULL AND enabled = true;

ALTER TABLE public.push_subscription_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_subscription_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscription_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_push_subscription_rate_limit(
  p_key_hash text,
  p_action text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_count integer;
  v_limit integer;
BEGIN
  IF p_key_hash IS NULL OR length(p_key_hash) <> 64 OR p_action NOT IN ('config', 'status', 'subscribe', 'unsubscribe') THEN
    RETURN false;
  END IF;
  -- Keep the abuse-control table bounded without requiring a separate
  -- scheduled cleanup job. The index above makes expiry pruning inexpensive.
  DELETE FROM public.push_subscription_rate_limits
  WHERE window_started_at < now() - interval '1 day';

  v_limit := CASE p_action
    WHEN 'config' THEN 30
    WHEN 'status' THEN 30
    ELSE 8
  END;
  INSERT INTO public.push_subscription_rate_limits(key_hash, action, window_started_at, request_count)
  VALUES (p_key_hash, p_action, now(), 1)
  ON CONFLICT (key_hash, action) DO UPDATE
    SET request_count = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN 1
          ELSE public.push_subscription_rate_limits.request_count + 1
        END,
        window_started_at = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN now()
          ELSE public.push_subscription_rate_limits.window_started_at
        END
  RETURNING request_count INTO v_count;
  RETURN v_count <= v_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_push_subscription_rate_limit(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_push_subscription_rate_limit(text, text) TO service_role;
);
  END IF;
END
$;

CREATE TABLE IF NOT EXISTS public.push_subscription_rate_limits (
  key_hash text NOT NULL,
  action text NOT NULL,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (key_hash, action)
);
CREATE INDEX IF NOT EXISTS push_subscription_rate_limits_window_idx
  ON public.push_subscription_rate_limits (window_started_at);

-- Existing browser subscriptions have no capability token and therefore
-- cannot be safely managed by the new status/unsubscribe API. Disable them
-- until each browser removes the old subscription and explicitly resubscribes.
UPDATE public.push_subscriptions
SET enabled = false, updated_at = now()
WHERE management_token_hash IS NULL AND enabled = true;

ALTER TABLE public.push_subscription_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_subscription_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.push_subscription_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_push_subscription_rate_limit(
  p_key_hash text,
  p_action text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_count integer;
  v_limit integer;
BEGIN
  IF p_key_hash IS NULL OR length(p_key_hash) <> 64 OR p_action NOT IN ('config', 'status', 'subscribe', 'unsubscribe') THEN
    RETURN false;
  END IF;
  -- Keep the abuse-control table bounded without requiring a separate
  -- scheduled cleanup job. The index above makes expiry pruning inexpensive.
  DELETE FROM public.push_subscription_rate_limits
  WHERE window_started_at < now() - interval '1 day';

  v_limit := CASE p_action
    WHEN 'config' THEN 30
    WHEN 'status' THEN 30
    ELSE 8
  END;
  INSERT INTO public.push_subscription_rate_limits(key_hash, action, window_started_at, request_count)
  VALUES (p_key_hash, p_action, now(), 1)
  ON CONFLICT (key_hash, action) DO UPDATE
    SET request_count = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN 1
          ELSE public.push_subscription_rate_limits.request_count + 1
        END,
        window_started_at = CASE
          WHEN public.push_subscription_rate_limits.window_started_at < now() - interval '1 minute' THEN now()
          ELSE public.push_subscription_rate_limits.window_started_at
        END
  RETURNING request_count INTO v_count;
  RETURN v_count <= v_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_push_subscription_rate_limit(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_push_subscription_rate_limit(text, text) TO service_role;

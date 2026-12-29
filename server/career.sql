CREATE TABLE IF NOT EXISTS public.after_hours_careers (
 owner_hash text PRIMARY KEY CHECK (length(owner_hash)=64),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 profile jsonb NOT NULL CHECK(jsonb_typeof(profile)='object' AND pg_column_size(profile)<65536),
 updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.after_hours_careers FROM PUBLIC;

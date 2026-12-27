-- Dedicated After Hours database only. No unrelated schemas or tables touched.
CREATE TABLE public.after_hours_rooms (
  code varchar(6) COLLATE "C" NOT NULL,
  state jsonb NOT NULL,
  version integer NOT NULL DEFAULT 0,
  expires_at timestamptz(3) NOT NULL,
  CONSTRAINT after_hours_rooms_pkey PRIMARY KEY (code),
  CONSTRAINT after_hours_rooms_code_check CHECK (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  CONSTRAINT after_hours_rooms_version_check CHECK (version >= 0),
  CONSTRAINT after_hours_rooms_state_check CHECK (
    COALESCE(jsonb_typeof(state) = 'object' AND jsonb_typeof(state->'code') = 'string' AND state->>'code' = code AND
      CASE WHEN jsonb_typeof(state->'keys') = 'array' THEN
        jsonb_array_length(state->'keys') BETWEEN 1 AND 2 AND
        jsonb_typeof(state->'keys'->0) = 'string' AND (state#>>'{keys,0}') ~ '^[a-f0-9]{64}$' AND
        (jsonb_array_length(state->'keys') = 1 OR (jsonb_typeof(state->'keys'->1) = 'string' AND (state#>>'{keys,1}') ~ '^[a-f0-9]{64}$' AND (state#>>'{keys,0}') <> (state#>>'{keys,1}')))
      ELSE false END, false)
  )
);
CREATE INDEX after_hours_rooms_expires_at_idx ON public.after_hours_rooms (expires_at);

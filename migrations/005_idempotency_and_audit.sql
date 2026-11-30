-- Booking request idempotency and minimal audit log. Additive only.
CREATE TABLE IF NOT EXISTS public.booking_idempotency (
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  key_hash text NOT NULL CHECK (length(key_hash)=64),
  request_hash text NOT NULL DEFAULT '',\n  response_json jsonb,
  booking_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (clinic_id,key_hash)
);
CREATE INDEX IF NOT EXISTS booking_idempotency_created_idx ON public.booking_idempotency(created_at);
CREATE TABLE IF NOT EXISTS public.audit_events (
  id bigserial PRIMARY KEY,
  clinic_id uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  actor_user_id text,
  actor_type text NOT NULL CHECK (actor_type IN ('public','staff','system')),
  event_type text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_events_clinic_created_idx ON public.audit_events(clinic_id,created_at DESC);
\n-- Upgrade existing test installations of migration 005 safely.\nALTER TABLE public.booking_idempotency ADD COLUMN IF NOT EXISTS request_hash text NOT NULL DEFAULT '';\n
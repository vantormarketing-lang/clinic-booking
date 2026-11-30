-- Associate authenticated staff users with a single doctor record within their clinic.
-- Idempotent so the deployment can safely reconcile any environment before serving traffic.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'doctors_id_clinic_unique'
      AND conrelid = 'public.doctors'::regclass
  ) THEN
    ALTER TABLE public.doctors
      ADD CONSTRAINT doctors_id_clinic_unique UNIQUE (id, clinic_id);
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.doctor_staff_links (
  user_id text NOT NULL,
  clinic_id uuid NOT NULL,
  doctor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT doctor_staff_links_pkey PRIMARY KEY (user_id, clinic_id),
  CONSTRAINT doctor_staff_links_doctor_unique UNIQUE (doctor_id, clinic_id),
  CONSTRAINT doctor_staff_links_staff_fkey
    FOREIGN KEY (user_id, clinic_id)
    REFERENCES public.staff (user_id, clinic_id) ON DELETE CASCADE,
  CONSTRAINT doctor_staff_links_doctor_fkey
    FOREIGN KEY (doctor_id, clinic_id)
    REFERENCES public.doctors (id, clinic_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS doctor_staff_links_clinic_doctor_idx
  ON public.doctor_staff_links (clinic_id, doctor_id);

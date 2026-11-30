-- Additive supporting indexes for common staff and availability queries.
-- Apply to an isolated Neon test branch first; no data is modified.
CREATE INDEX IF NOT EXISTS staff_clinic_role_idx
  ON public.staff (clinic_id, role);

CREATE INDEX IF NOT EXISTS time_off_doctor_window_idx
  ON public.time_off (doctor_id, starts_at, ends_at);

CREATE INDEX IF NOT EXISTS appointments_patient_start_idx
  ON public.appointments (patient_id, starts_at DESC);

CREATE INDEX IF NOT EXISTS appointments_clinic_start_idx
  ON public.appointments (clinic_id, starts_at DESC);

CREATE INDEX IF NOT EXISTS whatsapp_messages_clinic_status_idx
  ON public.whatsapp_messages (clinic_id, status, created_at DESC);

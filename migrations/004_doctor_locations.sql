-- Add a separate map address for each doctor.
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS address text;

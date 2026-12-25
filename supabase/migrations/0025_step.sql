-- Selbst eingestellte Gewichtsstufe je Gerät bzw. Übung (privat)
alter table public.machine_notes add column if not exists step_kg real;

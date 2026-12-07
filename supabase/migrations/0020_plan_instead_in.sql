-- Ersatz pro Gym: in Gym X statt der Plan-Übung eine andere (ersetzt die Bewegungsplätze)
alter table public.plan_day_exercises add column if not exists instead_in jsonb;

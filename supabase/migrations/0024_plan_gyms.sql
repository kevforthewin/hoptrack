-- Plan je Gym: in welchen Gyms eine Übung drankommt (leer = in allen)
alter table public.plan_day_exercises add column if not exists gyms jsonb;

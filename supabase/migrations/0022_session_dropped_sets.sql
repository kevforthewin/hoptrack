-- Weggewischte geplante Sätze je Übung (nur dieses Training)
alter table public.sessions add column if not exists dropped_sets jsonb;

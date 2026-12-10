-- Übung vorzeitig beendet: restliche geplante Sätze entfallen
alter table public.sessions add column if not exists ended_early jsonb;

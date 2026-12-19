-- „Reps noch drin“ pro Set und 34 weitere Katalog-Übungen
-- Einmal im Supabase SQL Editor ausführen. Erneutes Ausführen schadet nicht.

-- Optionale Angabe pro Set: wie viele Reps wären noch drin gewesen (0–3, 3 = drei oder mehr)
alter table public.sets add column if not exists rir smallint check (rir between 0 and 3);

-- Neue Übungen im Katalog (gleiche IDs wie in der App)
insert into public.exercises (id, name, type, muscle_group, split, free_weight, updated_at) values
  ('cable-chest-press', 'Brustpresse (Kabel)', 'weight_reps', 'Brust', 'push', null, 0),
  ('low-cable-fly', 'Kabelzug Fliegende von unten', 'weight_reps', 'Brust', 'push', null, 0),
  ('landmine-press', 'Landmine Press', 'weight_reps', 'Schultern', 'push', true, 0),
  ('cable-front-raise', 'Frontheben (Kabel)', 'weight_reps', 'Schultern', 'push', null, 0),
  ('y-raise', 'Y-Raises (Kurzhantel)', 'weight_reps', 'Schultern', 'push', true, 0),
  ('single-arm-pushdown', 'Trizepsdrücken einarmig (Kabel)', 'weight_reps', 'Trizeps', 'push', null, 0),
  ('single-arm-cable-row', 'Rudern einarmig (Kabel)', 'weight_reps', 'Rücken', 'pull', null, 0),
  ('chest-supported-row', 'Brustgestütztes Rudern (Kurzhantel)', 'weight_reps', 'Rücken', 'pull', true, 0),
  ('iso-row', 'Rudern einarmig (Maschine)', 'weight_reps', 'Rücken', 'pull', null, 0),
  ('close-grip-pulldown', 'Latzug eng (Untergriff)', 'weight_reps', 'Rücken', 'pull', null, 0),
  ('pendlay-row', 'Pendlay-Rudern', 'weight_reps', 'Rücken', 'pull', true, 0),
  ('rack-pull', 'Rack Pull', 'weight_reps', 'Rücken', 'pull', true, 0),
  ('cable-reverse-fly', 'Reverse Flys (Kabel)', 'weight_reps', 'Hintere Schulter', 'pull', null, 0),
  ('spider-curl', 'Spider Curls', 'weight_reps', 'Bizeps', 'pull', true, 0),
  ('bayesian-curl', 'Bizepscurl hinter dem Körper (Kabel)', 'weight_reps', 'Bizeps', 'pull', null, 0),
  ('rope-hammer-curl', 'Hammercurl am Seil', 'weight_reps', 'Bizeps', 'pull', null, 0),
  ('reverse-curl', 'Reverse Curls', 'weight_reps', 'Bizeps', 'pull', true, 0),
  ('good-morning', 'Good Mornings', 'weight_reps', 'Beinbeuger', 'legs', true, 0),
  ('reverse-hyper', 'Reverse Hyperextension', 'weight_reps', 'Gesäß', 'legs', null, 0),
  ('standing-leg-curl', 'Beinbeuger stehend', 'weight_reps', 'Beinbeuger', 'legs', null, 0),
  ('nordic-curl', 'Nordic Curls', 'bodyweight', 'Beinbeuger', 'legs', true, 0),
  ('single-leg-press', 'Beinpresse einbeinig', 'weight_reps', 'Beine', 'legs', null, 0),
  ('leg-press-calf-raise', 'Wadenheben an der Beinpresse', 'weight_reps', 'Waden', 'legs', null, 0),
  ('sissy-squat', 'Sissy Squats', 'bodyweight', 'Quadrizeps', 'legs', true, 0),
  ('pull-through', 'Pull Through (Kabel)', 'weight_reps', 'Gesäß', 'legs', null, 0),
  ('single-leg-rdl', 'Einbeiniges Kreuzheben (Kurzhantel)', 'weight_reps', 'Beinbeuger', 'legs', true, 0),
  ('reverse-lunge', 'Ausfallschritte rückwärts', 'weight_reps', 'Beine', 'legs', true, 0),
  ('walking-lunge', 'Ausfallschritte gehend', 'weight_reps', 'Beine', 'legs', true, 0),
  ('cable-abduction', 'Abduktion (Kabel)', 'weight_reps', 'Abduktoren', 'legs', null, 0),
  ('pallof-press', 'Pallof Press', 'weight_reps', 'Bauch', 'other', null, 0),
  ('woodchopper', 'Holzhacker (Kabel)', 'weight_reps', 'Bauch', 'other', null, 0),
  ('dead-bug', 'Dead Bugs', 'bodyweight', 'Bauch', 'other', true, 0),
  ('mountain-climber', 'Mountain Climbers', 'bodyweight', 'Bauch', 'other', true, 0),
  ('decline-situp', 'Sit-ups (Negativbank)', 'bodyweight', 'Bauch', 'other', true, 0)
on conflict (id) do update set name = excluded.name, type = excluded.type, muscle_group = excluded.muscle_group, split = excluded.split, free_weight = excluded.free_weight, updated_at = public.exercises.updated_at + 1
  where public.exercises.created_by is null;

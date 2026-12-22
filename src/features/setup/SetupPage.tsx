import { tn, tr, trName } from '../../i18n';
/**
 * Einrichtung wie ein Erstgespräch mit dem Coach: Erfahrung, Ziel, Tage, Zeit, Maschinen oder Freihantel, Gym.
 * Daraus ein Vorschlag mit Begründung – plus Pläne, die auch passen (nicht starr). Danach die Vorschau
 * mit Sätzen, Wiederholungen und warum jede Übung drin ist. Überall klar: alles lässt sich später ändern,
 * und der Plan läuft im Wechsel weiter – egal, wie oft du in einer Woche kommst.
 * Davor (mit Cloud, noch nicht angemeldet): Konto anlegen – nur dann sieht man Gyms und Geräte anderer.
 */
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { cloudEnabled } from '../../sync/supabase';
import { runSync, useSyncStore } from '../../sync/useSync';
import { AuthForm } from '../profile/AuthForm';
import { slotOfExercise, TEMPLATES, type GearStyle } from '../../domain/slots';
import { recommend, repStyleFor, type Experience, type Goal, type Profile } from '../../domain/recommend';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Check, ChevronDown, MapPin, Pencil, Plus, Repeat, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui';
import { TechnikTile } from '../../components/Technik';
import { ExerciseName, splitName } from '../../components/ExerciseName';
import { all, remove, save, setMeta } from '../../local/db';
import { addMyGym, myGyms, searchGyms } from '../../local/queries';
import { createPlanFromTemplate, setActivePlan } from '../../local/plans';
import type { Exercise, Gym, PlanDayExercise } from '../../model/types';

const STEPS = ['experience', 'goal', 'days', 'time', 'gear', 'gym', 'pick', 'plan'] as const;
type Step = (typeof STEPS)[number];

export function SetupPage() {
  const nav = useNavigate();
  const [stepIdx, setStepIdx] = useState(0);
  const step: Step = STEPS[stepIdx];
  const next = () => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1));
  const { auth } = useSyncStore();
  // Konto-Schritt nur, wenn beim Öffnen noch niemand angemeldet ist
  const [hadAccountStep] = useState(cloudEnabled && !auth);
  const [accountStep, setAccountStep] = useState(hadAccountStep);
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const afterLogin = useRef(false);
  useEffect(() => {
    if (!auth || !accountStep || afterLogin.current) return;
    afterLogin.current = true;
    (async () => {
      // bestehendes Konto mit Plan: Einrichtung ist überflüssig
      await runSync();
      if ((await all('plans')).length) nav('/', { replace: true });
      else setAccountStep(false);
    })();
  }, [auth, accountStep, nav]);
  const [gym, setGym] = useState<Gym | null>(null);
  const [profile, setProfile] = useState<Profile>({ experience: 'new', goal: 'build', days: 3, minutes: 60 });
  const [gear, setGear] = useState<GearStyle>('machines');
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => (setProfile((p) => ({ ...p, [k]: v })), next());
  const recs = recommend(profile);
  const [chosen, setChosen] = useState<string | null>(null);
  const pick = recs.find((r) => r.templateId === chosen) ?? recs[0];
  const [result, setResult] = useState<{ planId: string; templateId: string; freq: number; days: { id: string; name: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const exercises = useLiveQuery(async () => new Map((await all('exercises')).map((e) => [e.id, e])), []);

  /** Plan aus der gewählten Vorlage anlegen und die Vorschau zeigen */
  const build = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (result) await remove('plans', result.planId);
      const plan = await createPlanFromTemplate(pick.templateId, pick.freq, repStyleFor(profile), gym?.id, profile.minutes, gear);
      await setMeta('gearStyle', gear);
      await setActivePlan(plan.id);
      await setMeta('weeklyGoal', pick.freq);
      await setMeta('trainingMinutes', profile.minutes);
      const days = (await all('planDays')).filter((d) => d.planId === plan.id).sort((a, b) => a.order - b.order);
      // erster Tag des neuen Plans auf der Startseite vorausgewählt
      await setMeta('lastStart', { gymId: gym?.id ?? '', dayId: days[0]?.id ?? '' });
      setResult({ planId: plan.id, templateId: pick.templateId, freq: pick.freq, days: days.map((d) => ({ id: d.id, name: d.name })) });
      next();
    } finally {
      setBusy(false);
    }
  };

  const steps = STEPS.length + (hadAccountStep ? 1 : 0);
  const current = accountStep ? 0 : stepIdx + (hadAccountStep ? 1 : 0);
  return (
    <div className="flex min-h-[100dvh] flex-col pb-6 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
      <div className="mb-6 flex items-center gap-3">
        <button
          type="button"
          aria-label={tr('Zurück')}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900"
          onClick={async () => {
            if (accountStep) return nav('/');
            if (stepIdx === 0) return hadAccountStep && !auth ? setAccountStep(true) : nav('/');
            if (step === 'plan' && result) {
              // Zurück aus der Vorschau: erstellten Plan wieder entfernen
              await remove('plans', result.planId);
              setResult(null);
            }
            setStepIdx(stepIdx - 1);
          }}
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex flex-1 gap-1.5">
          {Array.from({ length: steps }, (_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i <= current ? 'bg-white' : 'bg-slate-800'}`} />
          ))}
        </div>
      </div>

      {accountStep && (
        <div className="flex flex-1 flex-col">
          <h1 className="text-[1.75rem] font-bold leading-tight">{authMode === 'signin' ? tr('Anmelden') : tr('Konto anlegen')}</h1>
          <p className="mb-5 mt-2 text-sm text-slate-400">{tr('Damit siehst du Gyms und Geräte, die andere schon eingetragen haben – und deine Trainings sind gesichert.')}</p>
          <AuthForm signupFirst onModeChange={setAuthMode} />
          <button type="button" onClick={() => setAccountStep(false)} className="mt-auto pt-6 text-center text-sm font-semibold text-slate-400">
            {tr('Ohne Konto weiter')}
            <span className="block text-xs font-normal text-slate-500">{tr('Gyms anderer siehst du dann nicht. Ein Konto kannst du später im Profil anlegen.')}</span>
          </button>
        </div>
      )}

      {!accountStep && (
        <div key={step} className="flex flex-1 animate-page-in flex-col">
          {step === 'experience' && (
            <Choice<Experience>
              title={tr('Wie lange trainierst du schon?')}
              hint={tr('Damit der Plan zu dir passt – nicht zu leicht, nicht zu viel.')}
              options={[
                { v: 'new', label: tr('Ich bin neu'), sub: tr('Jede Übung zeigen wir dir Schritt für Schritt') },
                { v: 'some', label: tr('Weniger als ein Jahr'), sub: tr('Du kennst die wichtigsten Geräte') },
                { v: 'long', label: tr('Länger als ein Jahr'), sub: tr('Du willst mehr Übungen pro Muskel') },
              ]}
              value={profile.experience}
              onPick={(v) => (setGear(v === 'new' ? 'machines' : 'mixed'), set('experience', v))}
            />
          )}

          {step === 'goal' && (
            <Choice<Goal>
              title={tr('Was willst du erreichen?')}
              options={[
                { v: 'build', label: tr('Muskeln aufbauen'), sub: tr('Mehr Muskeln, sichtbare Fortschritte') },
                { v: 'strength', label: tr('Stärker werden'), sub: tr('Schwerere Gewichte, weniger Reps') },
                { v: 'fit', label: tr('Fit und gesund bleiben'), sub: tr('Kompakt, mit Luft für anderen Sport') },
                { v: 'lose', label: tr('Abnehmen'), sub: tr('Muskeln erhalten – zusammen mit Cardio und Ernährung') },
              ]}
              value={profile.goal}
              onPick={(v) => set('goal', v)}
            />
          )}

          {step === 'days' && (
            <Choice<number>
              title={tr('Wie oft willst du ungefähr trainieren?')}
              hint={tr('Nur ein Richtwert – kein fester Wochenplan. Kommst du mal öfter oder seltener, machst du einfach mit dem nächsten Tag weiter.')}
              options={[
                { v: 2, label: tr('{0}× pro Woche', [2]), sub: tr('Wenig Zeit – trotzdem alles dabei') },
                { v: 3, label: tr('{0}× pro Woche', [3]), sub: tr('Der Klassiker') },
                { v: 4, label: tr('{0}× pro Woche', [4]), sub: tr('Mehr Übungen pro Muskel') },
                { v: 5, label: tr('5× oder öfter'), sub: tr('Für alle, die viel im Gym sind') },
              ]}
              value={profile.days}
              onPick={(v) => set('days', v)}
              note={tr('Lieber realistisch: 3 Tage, die du durchziehst, bringen mehr als 5, die du nicht schaffst.')}
            />
          )}

          {step === 'time' && (
            <Choice<number>
              title={tr('Wie viel Zeit hast du pro Training?')}
              hint={tr('Mit Pausen, ohne Umziehen.')}
              options={[
                { v: 45, label: tr('Etwa 45 Minuten'), sub: tr('5 Übungen à 3 Sets') },
                { v: 60, label: tr('Etwa eine Stunde'), sub: tr('7 Übungen à 3 Sets – der Standard') },
                { v: 75, label: tr('Mehr als eine Stunde'), sub: tr('8 Übungen à 3 Sets') },
              ]}
              value={profile.minutes}
              onPick={(v) => set('minutes', v)}
            />
          )}

          {step === 'gear' && (
            <Choice<GearStyle>
              title={tr('Lieber an Maschinen oder mit Free Weights?')}
              hint={tr('Nur der Start: Du kannst jede Übung später tauschen, und im Studio passt HopTrack den Plan an die vorhandenen Geräte an.')}
              options={[
                { v: 'machines', label: tr('Maschinen'), sub: tr('Geführte Bewegung – ideal zum Einstieg') },
                { v: 'mixed', label: tr('Gemischt'), sub: tr('Compound-Übungen mit Lang- und Kurzhantel, der Rest an Maschine und Kabel') },
                { v: 'free', label: tr('Free Weights'), sub: tr('Lang- und Kurzhanteln, dazu Klimmzüge') },
              ]}
              value={gear}
              onPick={(v) => (setGear(v), next())}
            />
          )}

          {step === 'gym' && <GymStep selected={gym} onPick={(g) => (setGym(g), setChosen(null), next())} onSkip={() => (setGym(null), setChosen(null), next())} />}

          {step === 'pick' && (
            <>
              <h1 className="text-[1.75rem] font-bold leading-tight">{tr('Unser Vorschlag für dich')}</h1>
              <p className="mt-2 text-sm text-slate-400">{tr('Alle funktionieren – nimm den, der sich für dich gut anfühlt.')}</p>
              <div className="mt-5 space-y-2" role="radiogroup" aria-label={tr('Plan')}>
                {recs.map((r, i) => {
                  const t = TEMPLATES.find((x) => x.id === r.templateId)!;
                  const on = r.templateId === pick.templateId;
                  return (
                    <button
                      key={r.templateId}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setChosen(r.templateId)}
                      className={`w-full rounded-2xl p-4 text-left transition-colors duration-200 ${on ? 'bg-slate-800 ring-1 ring-white/40' : 'bg-slate-900'}`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 text-lg font-bold">{t.name}</span>
                        {i === 0 ? (
                          <span className="chip bg-emerald-500/15 text-emerald-300">{tr('Empfohlen')}</span>
                        ) : (
                          <span className="chip bg-slate-700 text-slate-300">{tr('Passt auch')}</span>
                        )}
                      </span>
                      <span className="block text-sm text-slate-400">
                        {tn(t.days.length, '{0} Tag im Wechsel', '{0} Tage im Wechsel')} · {t.days.map((d) => d.name).join(' · ')}
                      </span>
                      {on && (
                        <ul className="mt-3 animate-fade-in space-y-1.5">
                          {r.reasons.map((x) => (
                            <li key={x} className="flex gap-2 text-sm text-slate-200">
                              <Check size={16} className="mt-0.5 shrink-0 text-emerald-400" />
                              {x}
                            </li>
                          ))}
                        </ul>
                      )}
                    </button>
                  );
                })}
              </div>
              <Flexible className="mt-4" />
              <div className="sticky bottom-0 mt-auto bg-black pb-[env(safe-area-inset-bottom)] pt-4">
                <Button className="w-full" onClick={build} disabled={busy}>
                  {tr('Plan ansehen')}
                </Button>
              </div>
            </>
          )}

          {step === 'plan' && result && exercises && (
            <>
              <h1 className="text-[1.75rem] font-bold leading-tight">{tr('Dein Plan steht.')}</h1>
              <p className="mt-2 text-sm text-slate-400">
                {[
                  TEMPLATES.find((t) => t.id === result.templateId)?.name,
                  tn(result.days.length, '{0} Tag im Wechsel', '{0} Tage im Wechsel'),
                  tr('Ziel {0}× pro Woche', [result.freq]),
                  gym && tr('Übungen passend zu {0}', [gym.name]),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <div className="mt-4 flex-1 space-y-3">
                {/* erster Tag aufgeklappt, die übrigen als eine Zeile – antippen klappt auf */}
                {result.days.map((d, i) => (
                  <DayCard key={d.id} name={d.name} first={i === 0} dayId={d.id} exercises={exercises} />
                ))}
                <Rules />
              </div>
              <div className="sticky bottom-0 mt-4 bg-black pb-[env(safe-area-inset-bottom)] pt-2">
                <Button className="w-full" onClick={() => nav('/')}>
                  {tr('Passt so – los geht’s')}
                </Button>
                {/* nimmt die Angst, sich festzulegen – und ist der Weg zum Anpassen */}
                <p className="py-3 text-center text-xs text-slate-500">
                  {tr('Übungen tauschen geht jederzeit, auch im Training.')}{' '}
                  <button type="button" className="font-semibold text-white underline underline-offset-2" onClick={() => nav(`/plan/${result.planId}`)}>
                    {tr('Jetzt anpassen')}
                  </button>
                </p>
                <p className="pb-3 text-center text-xs text-slate-500">
                  {tr('Schon Trainings in Hevy oder Strong?')}{' '}
                  <button type="button" className="font-semibold text-white underline underline-offset-2" onClick={() => nav('/profile', { state: { openData: true } })}>
                    {tr('Mitnehmen')}
                  </button>
                </p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Die zwei wichtigsten Botschaften: kein fester Wochenplan, alles änderbar */
function Flexible({ className = '' }: { className?: string }) {
  const Row = ({ icon, title, text }: { icon: ReactNode; title: string; text: string }) => (
    <div className="flex gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-slate-200">{icon}</span>
      <p className="text-sm">
        <span className="block font-semibold">{title}</span>
        <span className="text-slate-400">{text}</span>
      </p>
    </div>
  );
  return (
    <div className={`space-y-3 rounded-2xl bg-slate-900 p-4 ${className}`}>
      <Row
        icon={<Repeat size={16} />}
        title={tr('Kein fester Wochenplan')}
        text={tr('Du machst immer den nächsten Tag. Kommst du mal 2× statt 3×, geht es einfach dort weiter.')}
      />
      <Row icon={<Pencil size={16} />} title={tr('Alles anpassbar')} text={tr('Übungen tauschen, Sets ändern oder den Plan wechseln – jederzeit, auch im Training.')} />
    </div>
  );
}

/** Drei Spielregeln für den Start – einmal klar erklärt */
function Rules() {
  const rules = [
    { t: tr('Erste zwei Wochen: Gewicht finden'), d: tr('Hör 2–3 Reps vor dem Limit auf. Saubere Technik zählt mehr als das Gewicht.') },
    { t: tr('Steigern, wenn es passt'), d: tr('Schaffst du in allen Sets das obere Ende (z. B. 12), nimm das nächste Gewicht. HopTrack schlägt es dir vor.') },
    { t: tr('Immer der nächste Tag'), d: tr('Ob 2× oder 4× in einer Woche: Der Plan läuft im Wechsel weiter. Dein Wochenziel ist nur ein Richtwert.') },
  ];
  return (
    <section className="rounded-2xl bg-slate-900 p-4">
      <h2 className="text-lg font-bold">{tr('So startest du')}</h2>
      <ol className="mt-3 space-y-3">
        {rules.map((r, i) => (
          <li key={r.t} className="flex gap-3 text-sm">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-black">{i + 1}</span>
            <span>
              <span className="block font-semibold">{r.t}</span>
              <span className="text-slate-400">{r.d}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function GymStep({ selected, onPick, onSkip }: { selected: Gym | null; onPick: (g: Gym) => void; onSkip: () => void }) {
  const [q, setQ] = useState('');
  const mine = useLiveQuery(myGyms, []);
  const [hits, setHits] = useState<Gym[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) return setHits([]);
    searchGyms(q).then((r) => setHits(r.slice(0, 8)));
  }, [q]);
  const pick = async (g: Gym) => {
    await addMyGym(g.id);
    onPick(g);
  };
  const name = q.trim().replace(/\s+/g, ' ');
  const create = async () => pick(await save('gyms', { name }));
  return (
    <div className="flex flex-1 flex-col">
      <h1 className="text-[1.75rem] font-bold leading-tight">{tr('Wo trainierst du?')}</h1>
      <p className="mt-2 text-sm text-slate-400">{tr('Dann passen wir die Übungen an die Geräte dort an.')}</p>
      <label className="relative mt-5 block">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
        <input className="input pl-11" placeholder={tr('Studio oder Stadtteil, z. B. „Iron“')} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </label>
      {name.length >= 2 && !hits.some((g) => g.name.toLowerCase() === name.toLowerCase()) && (
        <button type="button" onClick={create} className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-dashed border-slate-700 px-4 py-3 text-left font-semibold">
          <Plus size={18} className="shrink-0" /> {tr('„{0}“ als neues Gym anlegen', [name])}
        </button>
      )}
      <ul className="mt-3 space-y-2">
        {(q.trim().length >= 2 ? hits : (mine ?? [])).map((g) => (
          <li key={g.id}>
            <button type="button" onClick={() => pick(g)} className="flex w-full items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-left">
              <MapPin size={18} className="shrink-0 text-slate-400" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{g.name}</span>
                <span className="block truncate text-xs text-slate-500">{[g.district, g.city].filter(Boolean).join(' · ')}</span>
              </span>
              {selected?.id === g.id && <Check size={18} className="text-emerald-400" />}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onSkip} className="mt-auto py-4 text-sm font-semibold text-slate-400">
        {tr('Überspringen – ohne Gym weiter')}
      </button>
    </div>
  );
}

function Choice<T extends string | number>({
  title,
  hint,
  options,
  value,
  onPick,
  note,
}: {
  title: string;
  hint?: string;
  options: { v: T; label: string; sub: string }[];
  value: T;
  onPick: (v: T) => void;
  /** kurzer Coach-Tipp unter den Antworten */
  note?: string;
}) {
  return (
    <div>
      <h1 className="text-[1.75rem] font-bold leading-tight">{title}</h1>
      {hint && <p className="mt-2 text-sm text-slate-400">{hint}</p>}
      <div className="mt-5 space-y-2">
        {options.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            onClick={() => onPick(o.v)}
            className={`w-full rounded-2xl px-4 py-4 text-left transition-[transform,background-color] duration-150 active:scale-[0.98] ${o.v === value ? 'bg-slate-800 ring-1 ring-white/30' : 'bg-slate-900'}`}
          >
            <span className="block text-lg font-semibold">{o.label}</span>
            <span className="block text-sm text-slate-400">{o.sub}</span>
          </button>
        ))}
      </div>
      {note && <p className="mt-4 rounded-2xl border border-slate-800 px-4 py-3 text-sm text-slate-400">{note}</p>}
    </div>
  );
}

function DayCard({ name, first, dayId, exercises }: { name: string; first: boolean; dayId: string; exercises: Map<string, Exercise> }) {
  const [open, setOpen] = useState(first);
  const pdes = useLiveQuery(async () => (await all('planDayExercises')).filter((p) => p.planDayId === dayId).sort((a, b) => a.order - b.order), [dayId]);
  const list = (pdes ?? []).map((p) => ({ p, e: exercises.get(p.exerciseId) })).filter((x): x is { p: PlanDayExercise; e: Exercise } => !!x.e);
  return (
    <section className="rounded-2xl bg-slate-900 p-3">
      <button type="button" aria-expanded={open} className="flex w-full items-center gap-2 text-left" onClick={() => setOpen(!open)}>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 font-bold">
            {name}
            {first && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">{tr('heute dran')}</span>}
          </span>
          {!open && <span className="block truncate text-xs text-slate-500">{list.map(({ e }) => splitName(trName(e.name)).title).join(', ')}</span>}
        </span>
        <ChevronDown size={18} className={`shrink-0 text-slate-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="mt-3 animate-fade-in space-y-2.5">
          {list.map(({ p, e }, i) => (
            <li key={`${e.id}-${i}`} className="flex items-center gap-3">
              <TechnikTile exercise={e} size="sm" />
              <span className="min-w-0 flex-1">
                <ExerciseName name={e.name} className="text-sm" />
                <span className="block text-xs text-slate-500">
                  {[`${p.sets ?? 3} × ${p.repMin ?? 8}–${p.repMax ?? 12}`, slotOfExercise(e.id)?.why].filter(Boolean).join(' · ')}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

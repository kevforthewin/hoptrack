import { tr, trName } from '../../i18n';
/**
 * Einrichtung in drei Fragen: Wo trainierst du? Wie oft? Was ist dein Ziel?
 * Daraus entsteht der passende Plan (Vorlage), aufgelöst auf die Geräte des Gyms – mit Vorschau,
 * „Passt so“ startet direkt, „Anpassen“ öffnet den Plan. Ohne Gym geht es genauso.
 * Davor (mit Cloud, noch nicht angemeldet): Konto anlegen – nur dann sieht man Gyms und Geräte anderer.
 */
import { useEffect, useRef, useState } from 'react';
import { cloudEnabled } from '../../sync/supabase';
import { runSync, useSyncStore } from '../../sync/useSync';
import { AuthForm } from '../profile/AuthForm';
import { PlanGuideModal } from '../profile/PlanGuide';
import { TEMPLATES } from '../../domain/slots';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Check, ChevronDown, MapPin, Plus, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui';
import { TechnikTile } from '../../components/Technik';
import { ExerciseName, splitName } from '../../components/ExerciseName';
import { all, remove, save, setMeta } from '../../local/db';
import { addMyGym, myGyms, searchGyms } from '../../local/queries';
import { createPlanFromTemplate, setActivePlan } from '../../local/plans';
import { planDayForGym, type DayPreviewItem } from '../../local/dayPlan';
import type { Exercise, Gym } from '../../model/types';

type Goal = 'build' | 'fit' | 'start';

/** Vorlage aus Häufigkeit und Ziel */
export function templateFor(perWeek: number, goal: Goal): { id: string; freq: number } {
  if (goal === 'start' || perWeek <= 2) return { id: 'full-body', freq: Math.min(3, Math.max(2, perWeek)) };
  if (goal === 'fit') return { id: 'full-body', freq: Math.min(3, perWeek) };
  if (perWeek >= 4) return { id: 'upper-lower', freq: 4 };
  return { id: 'ppl', freq: 3 };
}

export function SetupPage() {
  const nav = useNavigate();
  const [step, setStep] = useState(0);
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
  const [perWeek, setPerWeek] = useState(3);
  const [goal, setGoal] = useState<Goal>('build');
  const [guide, setGuide] = useState(false);
  const [result, setResult] = useState<{ planId: string; templateId: string; freq: number; days: { id: string; name: string; items: DayPreviewItem[] }[] } | null>(null);
  const exercises = useLiveQuery(async () => new Map((await all('exercises')).map((e) => [e.id, e])), []);

  const build = async (g: Goal) => {
    const t = templateFor(perWeek, g);
    await buildFrom(t.id, t.freq, g);
  };
  /** Plan aus einer Vorlage anlegen; beim Wechsel in der Erklärkarte ersetzt er den eben angelegten */
  const buildFrom = async (templateId: string, freq: number, g: Goal = goal) => {
    if (result) await remove('plans', result.planId);
    const plan = await createPlanFromTemplate(templateId, freq, g === 'start' || g === 'fit', gym?.id);
    await setActivePlan(plan.id);
    await setMeta('weeklyGoal', freq);
    if (gym) await setMeta('lastStart', { gymId: gym.id, dayId: '' });
    // erster Tag des neuen Plans auf der Startseite vorausgewählt
    const firstDay = (await all('planDays')).filter((d) => d.planId === plan.id).sort((a, b) => a.order - b.order)[0];
    if (firstDay) await setMeta('lastStart', { gymId: gym?.id ?? '', dayId: firstDay.id });
    const days = (await all('planDays')).filter((d) => d.planId === plan.id).sort((a, b) => a.order - b.order);
    const withItems = await Promise.all(days.map(async (d) => ({ id: d.id, name: d.name, items: gym ? await planDayForGym(d.id, gym.id) : [] })));
    setResult({ planId: plan.id, templateId, freq, days: withItems });
    setStep(3);
  };

  const steps = 4 + (hadAccountStep ? 1 : 0);
  const current = accountStep ? 0 : step + (hadAccountStep ? 1 : 0);
  return (
    <div className="flex min-h-[100dvh] flex-col pb-6 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
      <div className="mb-6 flex items-center gap-3">
        <button
          type="button"
          aria-label={tr('Zurück')}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900"
          onClick={async () => {
            if (accountStep) return nav('/');
            if (step === 0) return hadAccountStep && !auth ? setAccountStep(true) : nav('/');
            if (step === 3 && result) {
              // Zurück aus der Vorschau: erstellten Plan wieder entfernen
              await remove('plans', result.planId);
              setResult(null);
            }
            setStep(step - 1);
          }}
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex flex-1 gap-1.5">
          {Array.from({ length: steps }, (_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full ${i <= current ? 'bg-white' : 'bg-slate-800'}`} />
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

      {!accountStep && step === 0 && <GymStep selected={gym} onPick={(g) => (setGym(g), setStep(1))} onSkip={() => (setGym(null), setStep(1))} />}

      {!accountStep && step === 1 && (
        <Choice
          title={tr('Wie oft willst du trainieren?')}
          hint={tr('Pro Woche. Lieber realistisch – du kannst es jederzeit ändern.')}
          options={[
            { v: 2, label: tr('{0}× pro Woche', [2]), sub: tr('Ganzkörper – wenig Zeit, trotzdem alles dabei') },
            { v: 3, label: tr('{0}× pro Woche', [3]), sub: tr('Der Klassiker') },
            { v: 4, label: tr('{0}× pro Woche', [4]), sub: tr('Oberkörper und Beine im Wechsel') },
          ]}
          value={perWeek}
          onPick={(v) => (setPerWeek(v), setStep(2))}
        />
      )}

      {step === 2 && (
        <Choice
          title={tr('Was ist dein Ziel?')}
          options={[
            { v: 'build' as Goal, label: tr('Muskeln aufbauen'), sub: tr('Mehr Übungen pro Muskel, Gewichte steigern') },
            { v: 'fit' as Goal, label: tr('Fit und gesund bleiben'), sub: tr('Ganzkörper, kompakt') },
            { v: 'start' as Goal, label: tr('Ich fange gerade an'), sub: tr('Einfache Maschinen, die Technik zeigen wir dir in 3D') },
          ]}
          value={goal}
          onPick={(v) => {
            setGoal(v);
            void build(v);
          }}
        />
      )}

      {step === 3 && result && exercises && (
        <div className="flex flex-1 flex-col">
          <h1 className="text-[1.75rem] font-bold leading-tight">{tr('Dein Plan steht.')}</h1>
          <p className="mt-2 text-sm text-slate-400">
            {tr('{0}× pro Woche · {1}{2}', [result.freq, result.days.map((d) => d.name).join(' · '), gym ? tr(' · Übungen passend zu {0}', [gym.name]) : ''])}
          </p>
          <button type="button" className="mt-1 self-start text-sm font-semibold text-white underline underline-offset-2" onClick={() => setGuide(true)}>
            {tr('Warum dieser Plan? Pläne vergleichen')}
          </button>
          <PlanGuideModal
            open={guide}
            onClose={() => setGuide(false)}
            currentId={result.templateId}
            onPick={async (id) => {
              setGuide(false);
              const t = TEMPLATES.find((x) => x.id === id)!;
              // passende Häufigkeit: deine Wahl, wenn die Vorlage sie anbietet, sonst ihre Standard-Häufigkeit
              await buildFrom(id, t.frequencies.includes(perWeek) ? perWeek : t.frequencies[0]);
            }}
          />
          <div className="mt-4 flex-1 space-y-3">
            {/* erster Tag aufgeklappt, die übrigen als eine Zeile – antippen klappt auf */}
            {result.days.map((d, i) => (
              <DayCard key={d.id} name={d.name} first={i === 0} items={d.items} dayId={d.id} exercises={exercises} />
            ))}
          </div>
          <div className="sticky bottom-0 mt-4 bg-black pb-[env(safe-area-inset-bottom)] pt-2">
            <Button className="w-full" onClick={() => nav('/')}>
              {tr("Passt so – los geht's")}
            </Button>
            {/* nimmt die Angst, sich festzulegen – und ist der Weg zum Anpassen */}
            <p className="py-3 text-center text-xs text-slate-500">
              {tr('Übungen tauschen geht jederzeit, auch im Training.')}{' '}
              <button type="button" className="font-semibold text-white underline underline-offset-2" onClick={() => nav(`/plan/${result.planId}`)}>
                {tr('Jetzt anpassen')}
              </button>
            </p>
          </div>
        </div>
      )}
    </div>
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
}: {
  title: string;
  hint?: string;
  options: { v: T; label: string; sub: string }[];
  value: T;
  onPick: (v: T) => void;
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
            className={`w-full rounded-2xl px-4 py-4 text-left ${o.v === value ? 'bg-slate-800 ring-1 ring-white/30' : 'bg-slate-900'}`}
          >
            <span className="block text-lg font-semibold">{o.label}</span>
            <span className="block text-sm text-slate-400">{o.sub}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function DayCard({ name, first, items, dayId, exercises }: { name: string; first: boolean; items: DayPreviewItem[]; dayId: string; exercises: Map<string, Exercise> }) {
  const [open, setOpen] = useState(first);
  // ohne Gym: Übungen direkt aus dem Plan
  const fallback = useLiveQuery(
    async () => (items.length ? [] : (await all('planDayExercises')).filter((p) => p.planDayId === dayId).sort((a, b) => a.order - b.order)),
    [dayId, items.length],
  );
  const ids = items.length ? items.filter((i) => !i.skipped).map((i) => i.exerciseId) : (fallback ?? []).map((p) => p.exerciseId);
  const list = ids.map((id) => exercises.get(id)).filter((e): e is Exercise => !!e);
  return (
    <section className="rounded-2xl bg-slate-900 p-3">
      <button type="button" aria-expanded={open} className="flex w-full items-center gap-2 text-left" onClick={() => setOpen(!open)}>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 font-bold">
            {name}
            {first && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">{tr('als Erstes')}</span>}
          </span>
          {!open && <span className="block truncate text-xs text-slate-500">{list.map((e) => splitName(trName(e.name)).title).join(', ')}</span>}
        </span>
        <ChevronDown size={18} className={`shrink-0 text-slate-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul className="mt-2 animate-fade-in space-y-1.5">
          {list.map((e, i) => (
            <li key={`${e.id}-${i}`} className="flex items-center gap-3">
              <TechnikTile exercise={e} size="sm" />
              <ExerciseName name={e.name} className="text-sm" />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

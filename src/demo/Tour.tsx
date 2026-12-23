import { tr } from '../i18n';
import { MuscleShot } from '../components/MuscleShot';
import { askConfirm } from '../components/confirm';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, Check, Link2, Palmtree, Pencil, Repeat } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui';
import { all, getMeta, setMeta } from '../local/db';
import { hasDemo, loadDemo, removeDemo } from './demoData';

/* ---------- Bildelemente: echte Ausschnitte im Stil der App statt Symbolen ---------- */

function SetVisual() {
  const tiles = [
    { top: '50\u2009×\u200911', done: true },
    { top: '50\u2009×\u200912', done: true, best: true },
    { top: tr('Set {0}', [3]), sub: tr('zuletzt {0}', [9]) },
  ];
  return (
    <div className="w-full rounded-3xl bg-slate-900 p-4">
      <div className="flex items-center gap-3 text-left">
        <MuscleShot exercise={{ id: 'chest-press', muscleGroup: 'Brust' }} live />
        <span>
          <span className="block font-bold leading-tight">{tr('Brustpresse')}</span>
          <span className="text-xs text-slate-400">{tr('Studio Ehrenfeld')}</span>
        </span>
        <span className="ml-auto self-center text-3xl font-extrabold tracking-tight">
          50 <span className="text-sm font-semibold text-slate-400">kg</span>
        </span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {tiles.map((t, i) => (
          <span
            key={i}
            className={`flex h-12 flex-col items-center justify-center rounded-xl leading-tight tabular-nums ${t.done ? 'bg-slate-800' : 'ring-2 ring-inset ring-slate-50'}`}
          >
            <span className="flex items-center gap-1 text-sm font-bold">
              {t.done && <Check size={12} strokeWidth={3.6} className="text-goal" />}
              {t.top}
            </span>
            {t.best ? (
              <span className="rounded-full bg-best px-1.5 text-[9px] font-black leading-[14px] text-black">PR</span>
            ) : (
              <span className="text-xs text-slate-400">{t.sub ?? tr('zuletzt {0}', [10])}</span>
            )}
          </span>
        ))}
      </div>
      <div className="mt-3 grid h-16 grid-cols-[1fr_1fr_1.7fr_1fr_1fr] items-center rounded-2xl bg-black/40 p-1 tabular-nums">
        {[8, 9, 10, 11, 12].map((n) =>
          n === 10 ? (
            <span key={n} className="flex h-full flex-col items-center justify-center rounded-xl bg-slate-700 text-3xl font-extrabold leading-none">
              {n}
              <span className="mt-0.5 text-xs font-semibold leading-none text-slate-300">{tr('Reps')}</span>
            </span>
          ) : (
            <span key={n} className="text-center text-lg font-semibold text-slate-300">
              {n}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

function ModelVisual() {
  return (
    <div className="w-full space-y-2">
      <div className="rounded-2xl bg-slate-900 px-4 py-3 text-left opacity-70">
        <span className="block text-xs text-slate-500">{tr('Studio Südstadt')}</span>
        <span className="flex items-baseline justify-between">
          <span className="font-semibold">{tr('Brustpresse')}</span>
          <span className="text-sm font-semibold tabular-nums">45 kg × 12</span>
        </span>
      </div>
      <div className="flex items-center justify-center gap-2 py-1 text-xs font-semibold text-emerald-300">
        <Link2 size={15} /> {tr('Dieselbe Maschine? – Match')} <ArrowDown size={14} />
      </div>
      <div className="rounded-2xl bg-slate-800 px-4 py-3 text-left shadow-[0_10px_40px_-10px_rgba(48,209,88,0.4)]">
        <span className="flex items-center justify-between text-xs">
          <span className="text-slate-400">{tr('Studio Nippes · neu')}</span>
          <span className="whitespace-nowrap rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">{tr('Matched · Südstadt')}</span>
        </span>
        <span className="mt-0.5 flex items-baseline justify-between">
          <span className="font-semibold">{tr('Brustpresse')}</span>
          <span className="text-sm font-semibold tabular-nums">45 kg</span>
        </span>
      </div>
    </div>
  );
}

function TechnikVisual() {
  return (
    <div className="flex w-full items-center gap-4 rounded-3xl bg-slate-900 p-3 text-left">
      <img src={`${import.meta.env.BASE_URL}tour/press-loop.webp`} alt={tr('Brustpresse in Bewegung')} className="h-36 w-36 shrink-0 rounded-2xl bg-black object-cover" />
      <div className="min-w-0 space-y-1.5">
        <p className="font-bold">{tr('Brustpresse')}</p>
        <div className="flex flex-wrap gap-1">
          <span className="chip bg-[#d9594a]/20 text-[#f0a093]">{tr('Brust')}</span>
          <span className="chip bg-[#6b86d8]/15 text-[#a9baf0]">{tr('Vordere Schulter')}</span>
          <span className="chip bg-[#6b86d8]/15 text-[#a9baf0]">{tr('Trizeps')}</span>
        </div>
        <p className="text-xs leading-snug text-slate-400">{tr('Häufiger Fehler: Schultern nach vorne ziehen oder den Rücken vom Polster lösen.')}</p>
      </div>
    </div>
  );
}

function FlexVisual() {
  return (
    <div className="w-full space-y-1.5 rounded-3xl bg-slate-900 p-4 text-left">
      <div className="flex items-center justify-between rounded-xl px-3 py-2 opacity-60">
        <span className="text-sm font-semibold">{tr('Push')}</span>
        <span className="flex items-center gap-1 text-xs text-slate-400">
          <Check size={13} /> {tr('vor 12 Tagen')}
        </span>
      </div>
      <div className="mx-3 flex items-center gap-2 border-l-2 border-dashed border-slate-700 py-1.5 pl-3 text-xs text-slate-500">
        <Palmtree size={13} /> {tr('Urlaub – keine Termine verpasst')}
      </div>
      <div className="flex items-center justify-between rounded-xl bg-slate-800 px-3 py-2">
        <span className="text-sm font-semibold">{tr('Pull')}</span>
        <span className="chip bg-emerald-500/15 text-emerald-300">{tr('heute dran')}</span>
      </div>
    </div>
  );
}

function PlanVisual() {
  const days = [
    { name: tr('Full Body A'), ex: tr('Beinpresse · Brustpresse · Latzug · …'), next: true },
    { name: tr('Full Body B'), ex: tr('Kreuzheben (rumänisch) · Rudern · …') },
  ];
  return (
    <div className="w-full rounded-3xl bg-slate-900 p-4 text-left">
      <div className="mb-3 flex items-center justify-between">
        <span className="font-bold">{tr('Full Body')}</span>
        <span className="chip bg-emerald-500/15 text-emerald-300">{tr('Empfehlung von HopTrack')}</span>
      </div>
      <div className="space-y-1.5">
        {days.map((d) => (
          <div key={d.name} className={`rounded-xl px-3 py-2 ${d.next ? 'bg-slate-800' : 'opacity-60'}`}>
            <span className="flex items-center justify-between text-sm font-semibold">
              {d.name}
              {d.next && <span className="chip bg-emerald-500/15 text-emerald-300">{tr('heute dran')}</span>}
            </span>
            <span className="block truncate text-xs text-slate-400">{d.ex}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
        <Repeat size={13} /> {tr('5–8 Übungen à 3 Sets, je nach Zeit')}
      </p>
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
        <Pencil size={13} /> {tr('Übungen tauschen, Tage ergänzen, eigene Pläne bauen')}
      </p>
    </div>
  );
}

function StartVisual() {
  const steps = [
    { t: tr('Ein paar Fragen'), d: tr('Erfahrung, Ziel, wie oft, wie lange – und dein Gym.') },
    { t: tr('Plan empfohlen'), d: tr('Mit Begründung – du passt ihn an, wie du willst.') },
    { t: tr('Trainieren'), d: tr('Starten, Sets speichern, fertig.') },
  ];
  return (
    <ol className="w-full space-y-2 text-left">
      {steps.map((s, i) => (
        <li key={s.t} className="flex items-center gap-3 rounded-2xl bg-slate-900 px-4 py-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-black">{i + 1}</span>
          <span>
            <span className="block font-semibold">{s.t}</span>
            <span className="block text-xs leading-snug text-slate-400">{s.d}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

const SLIDES = [
  {
    visual: PlanVisual,
    kicker: tr('Dein Plan'),
    title: tr('Wir empfehlen, du entscheidest.'),
    text: tr('HopTrack empfiehlt dir einen Trainingsplan passend zu Erfahrung, Ziel und Zeit. Du passt ihn an – oder baust ihn dir einfach beim Trainieren, Übung für Übung.'),
  },
  {
    visual: FlexVisual,
    kicker: tr('Ohne Druck'),
    title: tr('Mal raus gewesen? Weiter geht’s.'),
    text: tr('Krank, Urlaub, viel los: Wenn der Alltag dazwischenkommt, machst du einfach da weiter, wo du aufgehört hast. Ohne festen Wochenplan, ohne schlechtes Gewissen.'),
  },
  {
    visual: TechnikVisual,
    kicker: tr('Technik'),
    title: tr('Unsicher bei einer Übung?'),
    text: tr('Schau dir die Bewegung vorher an – mit den Muskeln, die arbeiten, und den häufigsten Fehlern. So fühlst du dich im Training sicher.'),
  },
  {
    visual: SetVisual,
    kicker: tr('Dein Gym-Tracker'),
    title: tr('Letztes Mal 10, heute 11.'),
    text: tr('An jedem Set steht, was du zuletzt geschafft hast. Reps antippen, speichern – HopTrack markiert PRs und sagt dir, wann du steigern kannst.'),
  },
  {
    visual: ModelVisual,
    kicker: 'Machine Matching',
    title: tr('50 kg sind nicht überall 50 kg.'),
    text: tr('HopTrack merkt sich deine Gewichte pro Gym und Gerät. Im neuen Studio erkennst du gleiche Geräte mit einem Tipp – und startest mit deinem Gewicht statt zu raten.'),
  },
  {
    visual: StartVisual,
    kicker: tr('So startest du'),
    title: tr('In drei Schritten startklar.'),
    text: tr('Kostenlos, ohne Abo und ohne Konto – deine Daten bleiben auf deinem Handy.'),
  },
];

/** Rundgang beim ersten Start (oder aus dem Profil). */
export function Tour({ onDone }: { onDone: () => void }) {
  const nav = useNavigate();
  const [i, setI] = useState(0);
  const touch = useRef<number | null>(null);
  const last = i === SLIDES.length - 1;
  const go = (n: number) => setI(Math.max(0, Math.min(SLIDES.length - 1, n)));
  const finish = async (demo: boolean) => {
    await setMeta('tourSeen', true);
    // Gesundheitshinweis steht auf der letzten Folie – wer sie gesehen hat, bekommt ihn nicht noch einmal auf der Startseite
    if (last) await setMeta('healthAck', true);
    if (demo) await loadDemo();
    onDone();
    // ohne Beispieldaten: direkt in die Einrichtung (Gym, Häufigkeit, Ziel → fertiger Plan)
    nav(demo ? '/' : (await all('plans')).length ? '/' : '/setup');
  };
  // solange der Rundgang offen ist, scrollt die Seite dahinter nicht mit
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  // Portal an body: liegt über der Navigation und ist echt bildschirmfüllend, egal wo er geöffnet wird (Start, Profil)
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden overscroll-none bg-black px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-[max(env(safe-area-inset-top),1rem)]"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 50) go(i + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      {/* sanftes Licht hinter dem Bild */}
      <div className="pointer-events-none absolute -top-24 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#ff6a2c] opacity-[0.12] blur-3xl" />

      {/* Fortschritt wie bei Stories + Marke */}
      <div className="relative flex gap-1.5">
        {SLIDES.map((_, k) => (
          <button key={k} type="button" aria-label={tr('Seite {0}', [k + 1])} className="h-1 flex-1 rounded-full bg-slate-800" onClick={() => go(k)}>
            <span className={`block h-full rounded-full bg-white transition-all duration-500 ${k <= i ? 'w-full' : 'w-0'}`} />
          </button>
        ))}
      </div>
      <div className="relative mt-4 flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="h-7 w-7 rounded-lg" /> {tr('HopTrack')}
        </span>
        <button type="button" className="text-sm text-slate-500" onClick={() => finish(false)}>
          {tr('Überspringen')}
        </button>
      </div>

      {/* Folien */}
      <div className="relative flex-1">
        {SLIDES.map((s, k) => {
          const V = s.visual;
          return (
            <section
              key={k}
              aria-hidden={k !== i}
              className="absolute inset-0 flex flex-col transition-all duration-500 ease-out"
              style={{ opacity: k === i ? 1 : 0, transform: `translateX(${(k - i) * 24}px)`, pointerEvents: k === i ? 'auto' : 'none' }}
            >
              {/* Bildbereich mit fester Höhe, Bild oben bündig: Bild und Text beginnen auf jeder Folie an derselben Stelle */}
              <div className="flex h-[38vh] shrink-0 items-start pt-8 [@media(max-height:700px)]:h-[41vh] [@media(max-height:700px)]:pt-4 [@media(max-height:620px)]:h-[35vh] [@media(max-height:620px)]:pt-1">
                <div className="flex w-full origin-top justify-center [@media(max-height:700px)]:scale-[0.85] [@media(max-height:620px)]:scale-[0.72]">
                  <V />
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#ff8a50]">{s.kicker}</p>
                <h1 className="mt-2 text-[1.7rem] font-bold [@media(max-height:620px)]:text-[1.45rem] leading-[1.1] tracking-tight [@media(min-height:720px)]:text-[2rem]">
                  {s.title}
                </h1>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-400 [@media(max-height:620px)]:mt-1.5 [@media(max-height:620px)]:leading-snug [@media(min-height:720px)]:text-[15px]">
                  {s.text}
                </p>
              </div>
            </section>
          );
        })}
      </div>

      {last ? (
        <div className="relative space-y-2">
          <p className="pb-1 text-center text-xs leading-snug text-slate-500">
            {tr('HopTrack ersetzt keine ärztliche Beratung. Steigere vorsichtig und brich bei Schmerzen ab.')}{' '}
            <Link to="/rechtliches?s=gesundheit" className="text-slate-300 underline underline-offset-2">
              {tr('Mehr dazu')}
            </Link>
          </p>
          <Button className="w-full" onClick={() => finish(false)}>
            {tr('Loslegen')}
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => finish(true)}>
            {tr('Erst mit Beispieldaten umsehen')}
          </Button>
        </div>
      ) : (
        <Button className="relative w-full" onClick={() => go(i + 1)}>
          {tr('Weiter')}
        </Button>
      )}
    </div>,
    document.body,
  );
}

/** Rundgang automatisch beim ersten Start zeigen */
export function useFirstRunTour() {
  return useLiveQuery(async () => !(await getMeta<boolean>('tourSeen')), []);
}

/** Hinweis, solange Beispieldaten geladen sind */
export function DemoBanner() {
  const demo = useLiveQuery(hasDemo, []);
  if (!demo) return null;
  return (
    <div className="mb-4 flex items-center gap-3 rounded-card bg-best/10 px-4 py-3 text-sm">
      <span className="flex-1 text-best">{tr('Du siehst Beispieldaten – probier alles aus.')}</span>
      <button
        type="button"
        className="shrink-0 font-semibold text-white"
        onClick={async () => (await askConfirm(tr('Beispieldaten entfernen?'), { ok: tr('Entfernen') })) && removeDemo()}
      >
        {tr('Entfernen')}
      </button>
    </div>
  );
}

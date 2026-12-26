/**
 * Import aus anderen Apps: CSV-Export von Hevy und Strong.
 *
 * Hevy:   "title","start_time","end_time","description","exercise_title","superset_id","exercise_notes",
 *         "set_index","set_type","weight_kg"|"weight_lbs","reps","distance_km"|"distance_miles","duration_seconds","rpe"
 * Strong: Date;Workout Name;Duration;Exercise Name;Set Order;Weight;Reps;Distance;Seconds;Notes;Workout Notes;RPE
 *         (Trennzeichen , oder ;  – Gewicht in der Einheit, die in Strong eingestellt war)
 *
 * Reine Funktionen (ohne Datenbank): Datei lesen, Trainings bilden, Übungen dem Katalog zuordnen.
 */

export type ExternalSource = 'hevy' | 'strong';
export type ExternalSetType = 'warmup' | 'drop' | 'failure' | undefined;

export interface ExternalSet {
  weightKg?: number;
  reps?: number;
  durationSec?: number;
  distanceKm?: number;
  type: ExternalSetType;
}
export interface ExternalExercise {
  name: string;
  sets: ExternalSet[];
}
export interface ExternalWorkout {
  /** stabiler Schlüssel (Quelle + Start + Titel) – erneuter Import legt nichts doppelt an */
  key: string;
  title: string;
  startedAt: number;
  finishedAt?: number;
  notes?: string;
  exercises: ExternalExercise[];
}
export interface ExternalFile {
  source: ExternalSource;
  /** Einheit steht in der Datei (Hevy) – sonst muss der Nutzer sie wählen (Strong) */
  unitKnown: boolean;
  workouts: ExternalWorkout[];
}

const LB = 0.45359237;
const MILE = 1.609344;

/* ------------------------------- CSV lesen ------------------------------- */

/** CSV mit Anführungszeichen, Zeilenumbrüchen in Feldern und , oder ; als Trennzeichen */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.slice(0, src.indexOf('\n') === -1 ? undefined : src.indexOf('\n'));
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((f) => f !== '')) rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f !== '')) rows.push(row);
  return rows;
}

const num = (s: string | undefined): number | undefined => {
  if (s === undefined) return undefined;
  const t = s.trim().replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
};

/** „26 Jan 2024, 18:05“ (Hevy), „2024-01-26 18:05:00“ (Strong) oder ISO → ms (lokale Zeit) */
export function parseDate(s: string): number | undefined {
  const t = s.trim();
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3], +iso[4], +iso[5], +(iso[6] ?? 0)).getTime();
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const h = t.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})/);
  if (h) {
    const m = months.indexOf(h[2].toLowerCase());
    if (m >= 0) return new Date(+h[3], m, +h[1], +h[4], +h[5]).getTime();
  }
  const d = Date.parse(t);
  return Number.isFinite(d) ? d : undefined;
}

/** Strong-Dauer „1h 5m“, „45m“, „3600“ → Sekunden */
function parseDuration(s: string | undefined): number | undefined {
  if (!s) return undefined;
  const plain = num(s);
  if (plain !== undefined) return plain;
  const h = Number(s.match(/(\d+)\s*h/)?.[1] ?? 0);
  const m = Number(s.match(/(\d+)\s*m/)?.[1] ?? 0);
  const sec = Number(s.match(/(\d+)\s*s/)?.[1] ?? 0);
  const total = h * 3600 + m * 60 + sec;
  return total || undefined;
}

/* ------------------------------ Datei lesen ------------------------------ */

export function readExternalCsv(text: string, opts: { pounds?: boolean } = {}): ExternalFile {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('empty');
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => names.map((n) => head.indexOf(n)).find((i) => i >= 0) ?? -1;
  const get = (r: string[], i: number) => (i >= 0 ? r[i] : undefined);

  if (head.includes('exercise_title') && head.includes('start_time')) {
    // Hevy
    const iTitle = col('title');
    const iStart = col('start_time');
    const iEnd = col('end_time');
    const iDesc = col('description');
    const iEx = col('exercise_title');
    const iType = col('set_type');
    const iKg = col('weight_kg');
    const iLbs = col('weight_lbs');
    const iReps = col('reps');
    const iKm = col('distance_km');
    const iMi = col('distance_miles');
    const iDur = col('duration_seconds');
    const sets = rows.slice(1).map((r) => {
      const kg = num(get(r, iKg));
      const lbs = num(get(r, iLbs));
      const km = num(get(r, iKm));
      const mi = num(get(r, iMi));
      const t = (get(r, iType) ?? '').trim().toLowerCase();
      return {
        title: (get(r, iTitle) ?? '').trim(),
        start: get(r, iStart) ?? '',
        end: get(r, iEnd),
        notes: get(r, iDesc)?.trim() || undefined,
        exercise: (get(r, iEx) ?? '').trim(),
        set: {
          weightKg: kg ?? (lbs !== undefined ? lbs * LB : undefined),
          reps: num(get(r, iReps)),
          durationSec: num(get(r, iDur)),
          distanceKm: km ?? (mi !== undefined ? mi * MILE : undefined),
          type: t === 'warmup' ? 'warmup' : t === 'dropset' ? 'drop' : t === 'failure' ? 'failure' : undefined,
        } as ExternalSet,
      };
    });
    return { source: 'hevy', unitKnown: true, workouts: group('hevy', sets) };
  }

  if (head.includes('exercise name') && head.includes('date')) {
    // Strong
    const iDate = col('date');
    const iName = col('workout name');
    const iDur = col('duration');
    const iEx = col('exercise name');
    const iOrder = col('set order');
    const iW = col('weight', 'weight (kg)', 'weight (lbs)');
    const lbsHeader = head.includes('weight (lbs)');
    const kgHeader = head.includes('weight (kg)');
    const iReps = col('reps');
    const iDist = col('distance', 'distance (km)', 'distance (mi)');
    const iSec = col('seconds');
    const iNotes = col('workout notes');
    const pounds = lbsHeader || (!kgHeader && !!opts.pounds);
    const sets = rows.slice(1).map((r) => {
      const w = num(get(r, iW));
      const d = num(get(r, iDist));
      const order = (get(r, iOrder) ?? '').trim().toUpperCase();
      const start = get(r, iDate) ?? '';
      const startMs = parseDate(start);
      const dur = parseDuration(get(r, iDur));
      return {
        title: (get(r, iName) ?? '').trim(),
        start,
        endMs: startMs !== undefined && dur ? startMs + dur * 1000 : undefined,
        notes: get(r, iNotes)?.trim() || undefined,
        exercise: (get(r, iEx) ?? '').trim(),
        // Strong schreibt Pausen-Timer als eigene Zeilen
        skip: /rest timer/i.test(order),
        set: {
          weightKg: w === undefined ? undefined : pounds ? w * LB : w,
          reps: num(get(r, iReps)),
          durationSec: num(get(r, iSec)),
          distanceKm: d === undefined ? undefined : pounds ? d * MILE : d,
          type: order === 'W' ? 'warmup' : order === 'D' ? 'drop' : order === 'F' ? 'failure' : undefined,
        } as ExternalSet,
      };
    });
    return {
      source: 'strong',
      unitKnown: lbsHeader || kgHeader,
      workouts: group(
        'strong',
        sets.filter((s) => !s.skip),
      ),
    };
  }
  throw new Error('unknown');
}

function group(
  source: ExternalSource,
  rows: { title: string; start: string; end?: string; endMs?: number; notes?: string; exercise: string; set: ExternalSet }[],
): ExternalWorkout[] {
  const byKey = new Map<string, ExternalWorkout>();
  for (const r of rows) {
    const startedAt = parseDate(r.start);
    if (startedAt === undefined || !r.exercise) continue;
    const s = r.set;
    // leere Zeilen (z. B. Übung ohne erfasste Sätze) überspringen
    if (!s.reps && !s.weightKg && !s.durationSec && !s.distanceKm) continue;
    const key = `${source}|${startedAt}|${r.title}`;
    let w = byKey.get(key);
    if (!w) {
      const end = r.endMs ?? (r.end ? parseDate(r.end) : undefined);
      w = { key, title: r.title, startedAt, finishedAt: end && end > startedAt ? end : startedAt + 60 * 60 * 1000, notes: r.notes, exercises: [] };
      byKey.set(key, w);
    }
    // gleiche Übung direkt hintereinander zusammenfassen, sonst neue Übung (z. B. im Supersatz abwechselnd)
    const last = w.exercises.at(-1);
    const ex = last && last.name === r.exercise ? last : w.exercises.find((e) => e.name === r.exercise);
    if (ex) ex.sets.push(s);
    else w.exercises.push({ name: r.exercise, sets: [s] });
  }
  return [...byKey.values()].sort((a, b) => a.startedAt - b.startedAt);
}

/* --------------------------- Übungen zuordnen ---------------------------- */

/** Cardio-Übungen aus Hevy/Strong → Cardio-Art in HopTrack */
const CARDIO: [RegExp, string][] = [
  [/treadmill/, 'treadmill'],
  [/ski ?erg|skiing machine/, 'skierg'],
  [/jump rope|skipping|rope jump/, 'jump-rope'],
  [/running|^run\b|jogging/, 'run'],
  [/stationary bike|spinning|air bike|assault bike|exercise bike|bike \(machine\)/, 'bike'],
  [/cycling|bike/, 'cycling'],
  [/elliptical|cross trainer/, 'cross-trainer'],
  [/rowing machine|^rowing|rower|ergometer/, 'rower'],
  [/stair|step mill|stepmill|stairmaster/, 'stairs'],
  [/swim/, 'swim'],
  [/walk|hiking/, 'walk'],
];
export function cardioKindOf(name: string): string | undefined {
  const n = norm(name);
  if (/lunge|farmer|dumbbell|kettlebell|carry|band|monster/.test(n)) return undefined;
  return CARDIO.find(([re]) => re.test(n))?.[1];
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‐-―]/g, '-')
    .replace(/\s*-\s*/g, ' ')
    .replace(/\((weighted|bodyweight|assisted)\)/g, (m) => (m === '(assisted)' ? 'assisted' : ''))
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Englische Namen (wie in Hevy und Strong, meist „Übung (Gerät)“) → Katalog-ID.
 * Reihenfolge zählt: Speziellere Regeln zuerst.
 */
const RULES: [RegExp, string][] = [
  // Brust
  // Ganzkörper und Tragen
  [/\bburpee/, 'burpee'],
  [/box jump/, 'box-jump'],
  [/(power|hang) clean|^clean( \(|$)/, 'power-clean'],
  [/thruster/, 'thruster'],
  [/turkish get ?up/, 'turkish-get-up'],
  [/\bsled\b/, 'sled-push'],
  [/farmer/, 'farmers-walk'],
  [/suitcase (carry|walk)/, 'suitcase-carry'],
  [/ball slam|slam ball/, 'medball-slam'],
  [/wall ball/, 'wall-ball'],
  [/battle rope/, 'battle-ropes'],
  [/jumping jack/, 'jumping-jacks'],
  [/high knees/, 'high-knees'],
  [/dead hang/, 'dead-hang'],
  // Brust
  [/floor press/, 'floor-press'],
  [/squeeze press|hex press|crush press/, 'db-squeeze-press'],
  [/close grip bench|bench press close grip/, 'close-grip-bench-press'],
  [/decline (bench )?press.*dumbbell|decline dumbbell (bench )?press/, 'db-decline-press'],
  [/incline (bench )?press.*dumbbell|incline dumbbell (bench )?press/, 'db-incline-press'],
  [/incline (chest )?press.*machine|incline chest press/, 'incline-chest-press'],
  [/incline bench press/, 'incline-bench-press'],
  [/decline (chest )?press.*machine/, 'decline-chest-press'],
  [/chest press.*cable|cable chest press|standing cable press/, 'cable-chest-press'],
  [/(incline|chest supported).*(rear delt|reverse) (fly|raise)|(rear delt|reverse) fly.*(incline|chest supported)/, 'incline-reverse-fly'],
  [/low to high.*(chop|twist)|(chop|twist).*(low to high|down to up|from below)/, 'low-woodchopper'],
  [/low (cable )?fly|cable fly.*low|low to high/, 'low-cable-fly'],
  [/decline bench press/, 'decline-bench-press'],
  [/bench press.*dumbbell|dumbbell bench press/, 'db-bench-press'],
  [/bench press/, 'bench-press'],
  [/chest press|iso lateral chest press|converging chest press/, 'chest-press'],
  [/incline.*fly.*cable|(cable incline|incline cable).*fly/, 'incline-cable-fly'],
  [/pec deck|butterfly|chest fly.*machine|seated fly/, 'butterfly'],
  [/incline.*fly.*dumbbell|incline (dumbbell |chest )?fly/, 'db-incline-fly'],
  [/high (cable )?fly|cable fly.*high|high to low/, 'high-cable-fly'],
  [/(bench|lying).*cable fly|cable fly.*(bench|lying)/, 'cable-bench-fly'],
  [/cable (fly|crossover)|chest fly.*cable|crossover/, 'cable-fly'],
  [/(chest )?fly.*dumbbell|dumbbell fly/, 'db-fly'],
  [/bench dip/, 'bench-dips'],
  [/assisted.*\bdips?\b|\bdips?\b.*assisted/, 'assisted-dip'],
  [/seated dip|dip.*machine/, 'dip-machine'],
  [/\bdips?\b/, 'dips'],
  [/(close grip|diamond|narrow).*push ?up|push ?up.*(close grip|diamond|narrow)/, 'close-grip-push-up'],
  [/(decline|feet elevated).*push ?up/, 'feet-elevated-push-up'],
  [/(incline|hands elevated).*push ?up/, 'hands-elevated-push-up'],
  [/pike push ?up/, 'pike-push-up'],
  [/knees?.*push ?up|push ?up.*knee|modified push ?up/, 'knee-push-up'],
  [/push ?up/, 'push-up'],
  [/pull ?over.*dumbbell|dumbbell pull ?over/, 'db-pullover'],
  // Schultern
  [/landmine press/, 'landmine-press'],
  [/push press/, 'push-press'],
  [/plate front raise|front raise.*plate/, 'plate-front-raise'],
  [/front raise.*cable|cable front raise/, 'cable-front-raise'],
  [/\by raise.*cable|cable y raise/, 'cable-y-raise'],
  [/\by raise/, 'y-raise'],
  [/(rear delt|reverse) fly.*cable|cable (rear delt|reverse) fly/, 'cable-reverse-fly'],
  [/arnold/, 'arnold-press'],
  [
    /standing (overhead|shoulder|military) press.*dumbbell|(overhead|shoulder|military) press.*dumbbell.*standing|standing dumbbell (overhead|shoulder) press/,
    'db-standing-shoulder-press',
  ],
  [/(single arm|one arm).*(overhead|shoulder|military) press.*dumbbell|(single arm|one arm) dumbbell (overhead|shoulder) press/, 'single-arm-db-press'],
  [/(overhead|shoulder|military) press.*dumbbell|seated (overhead|shoulder) press.*dumbbell|dumbbell shoulder press/, 'db-shoulder-press'],
  [/(overhead|shoulder) press.*machine|shoulder press machine/, 'shoulder-press'],
  [/seated (overhead|shoulder|military|barbell) press|(overhead|shoulder|military) press.*seated/, 'seated-overhead-press'],
  [/(overhead|military|strict) press/, 'overhead-press'],
  [/seated lateral raise|lateral raise.*seated/, 'db-seated-lateral-raise'],
  [/incline lateral raise/, 'db-incline-lateral-raise'],
  [/lateral raise.*cable|cable lateral/, 'cable-lateral-raise'],
  [/lateral raise.*machine/, 'lateral-raise-machine'],
  [/lateral raise/, 'db-lateral-raise'],
  [/front raise/, 'db-front-raise'],
  [/upright row.*cable|cable upright row/, 'cable-upright-row'],
  [/upright row/, 'upright-row'],
  [/face pull/, 'face-pull'],
  [/(rear delt|reverse) fly.*(machine|pec deck)|rear delt.*machine/, 'reverse-fly'],
  [/(rear delt|reverse) fly|rear delt raise/, 'rear-delt-fly-db'],
  [/internal rotation/, 'internal-rotation'],
  [/external rotation/, 'external-rotation'],
  [/shrug.*smith|smith.*shrug/, 'smith-shrug'],
  [/shrug.*(trap|hex) bar|(trap|hex) bar.*shrug/, 'trap-bar-shrug'],
  [/shrug.*barbell|barbell shrug/, 'barbell-shrug'],
  [/shrug.*machine/, 'shrug-machine'],
  [/shrug/, 'shrug'],
  // Trizeps
  [/(skull ?crusher|lying triceps? extension|french press).*dumbbell/, 'db-skullcrusher'],
  [/jm press/, 'jm-press'],
  [/cross ?(over |body )?(cable )?triceps? extension|cross cable triceps?/, 'cross-cable-triceps'],
  [/(overhead )?triceps? extension.*(barbell|ez)|(barbell|ez bar).*overhead triceps/, 'ez-overhead-triceps'],
  [/skull ?crusher|lying triceps? extension|french press/, 'skullcrusher'],
  [/(overhead )?triceps? extension.*dumbbell|overhead dumbbell triceps/, 'db-overhead-triceps'],
  [/(single arm|one arm).*(overhead )?triceps? extension.*cable/, 'single-arm-overhead-triceps'],
  [/overhead triceps?|triceps? extension.*cable/, 'overhead-triceps'],
  [/triceps? kick ?back.*cable|cable triceps? kick ?back/, 'cable-triceps-kickback'],
  [/triceps? kick ?back/, 'triceps-kickback'],
  [/(single arm|one arm).*push ?down|push ?down.*(single arm|one arm)/, 'single-arm-pushdown'],
  [/(reverse|underhand).*(push|press) ?down/, 'reverse-grip-pushdown'],
  [/rope.*(push|press) ?down|(push|press) ?down.*rope/, 'rope-pushdown'],
  [/triceps? (push ?down|press ?down)|push ?down/, 'triceps-pushdown'],
  [/triceps?.*machine|triceps? extension/, 'triceps-press'],
  // Rücken
  [/straight arm/, 'straight-arm-pulldown'],
  [/(single arm|one arm).*pull ?down/, 'single-arm-pulldown'],
  [/(neutral|parallel|v) (grip|bar).*pull ?down|pull ?down.*(neutral|parallel)/, 'neutral-pulldown'],
  [/(close grip|reverse grip|underhand).*pull ?down|pull ?down.*(close grip|reverse grip|underhand)/, 'close-grip-pulldown'],
  [/lat pull ?down|pull ?down/, 'lat-pulldown'],
  [/chin ?up/, 'chin-up'],
  [/assisted pull ?up|pull ?up assisted|pull ?up.*machine/, 'assisted-pullup'],
  [/pull ?up.*band|band(ed)? pull ?up/, 'band-pullup'],
  [/neutral grip pull ?up|pull ?up.*neutral/, 'neutral-pullup'],
  [/pull ?up/, 'pullup'],
  [/inverted row|australian/, 'inverted-row'],
  [/chest supported t ?bar|t ?bar row.*chest supported/, 'chest-supported-t-bar-row'],
  [/meadows|landmine row/, 'meadows-row'],
  [/t ?bar row/, 't-bar-row'],
  [/high row/, 'high-row'],
  [/(single arm|one arm).*cable row|cable row.*(single arm|one arm)/, 'single-arm-cable-row'],
  [/chest supported.*row|seal row|incline.*row.*dumbbell/, 'chest-supported-row'],
  [/(single arm|one arm).*row.*machine/, 'iso-row'],
  [/pendlay/, 'pendlay-row'],
  [/renegade/, 'renegade-row'],
  [/bent over.*row.*dumbbell|dumbbell bent over row|bent over dumbbell row/, 'db-bent-over-row'],
  [/(reverse grip|underhand|yates).*row/, 'underhand-barbell-row'],
  [/(cable|seated).*row.*wide|wide.*(cable|seated).*row/, 'wide-cable-row'],
  [/(seated|cable) row.*cable|seated cable row|cable row/, 'cable-row'],
  [/row.*machine|machine row|iso lateral row|seated row/, 'seated-row'],
  [/(one arm|single arm|dumbbell).*row|row.*dumbbell/, 'db-row'],
  [/(bent over|barbell) row|row.*barbell/, 'barbell-row'],
  [/pullover.*machine/, 'pullover'],
  [/reverse hyper/, 'reverse-hyper'],
  [/(back|lower back) extension.*machine|lower back machine/, 'back-extension-machine'],
  [/superman/, 'superman'],
  [/back extension|hyperextension/, 'back-extension'],
  // Bizeps
  [/behind.*wrist curl|wrist curl.*behind/, 'behind-back-wrist-curl'],
  [/reverse wrist curl|wrist curl.*reverse|(palms down|behind).*wrist curl/, 'reverse-wrist-curl'],
  [/wrist curl/, 'wrist-curl'],
  [/zottman/, 'db-zottman-curl'],
  [/drag curl/, 'drag-curl'],
  [/cross ?body.*curl/, 'cross-body-hammer-curl'],
  [/incline hammer|hammer curl.*incline/, 'incline-hammer-curl'],
  [/(high|overhead).*cable.*curl|overhead curl/, 'high-cable-curl'],
  [/spider curl/, 'spider-curl'],
  [/bayesian|behind the back.*curl/, 'bayesian-curl'],
  [/hammer curl.*(rope|cable)|rope hammer/, 'rope-hammer-curl'],
  [/reverse (grip )?curl.*cable|cable reverse (grip )?curl/, 'cable-reverse-curl'],
  [/reverse (grip )?curl/, 'reverse-curl'],
  [/preacher.*machine|machine preacher/, 'biceps-curl-machine'],
  [/preacher.*cable|cable preacher/, 'cable-preacher-curl'],
  [/preacher.*dumbbell|dumbbell preacher/, 'db-preacher-curl'],
  [/preacher|scott/, 'preacher-curl'],
  [/hammer curl/, 'hammer-curl'],
  [/concentration curl/, 'concentration-curl'],
  [/incline.*curl/, 'incline-db-curl'],
  [/curl.*ez|ez bar curl/, 'ez-curl'],
  [/(single arm|one arm).*(curl.*cable|cable curl)/, 'single-arm-cable-curl'],
  [/(?<!leg )curl.*cable|cable curl/, 'cable-curl'],
  [/(biceps?|bicep) curl.*machine/, 'biceps-curl-machine'],
  [/curl.*barbell|barbell curl/, 'barbell-curl'],
  [/(biceps?|bicep|dumbbell) curl/, 'db-curl'],
  // Beine
  [/calf (raise|press).*leg press|leg press calf/, 'leg-press-calf-raise'],
  [/seated calf/, 'seated-calf-raise'],
  [/(single leg|one leg).*calf (raise|press)/, 'single-leg-calf-raise'],
  [/donkey calf/, 'donkey-calf-raise'],
  [/calf (raise|press).*dumbbell|dumbbell calf/, 'db-calf-raise'],
  [/calf (raise|press)/, 'calf-raise'],
  [/(single leg|one leg).*(deadlift|rdl)/, 'single-leg-rdl'],
  [/rack pull/, 'rack-pull'],
  [/good morning/, 'good-morning'],
  [/romanian deadlift.*dumbbell|dumbbell romanian|rdl.*dumbbell/, 'db-rdl'],
  [/stiff leg|straight leg deadlift/, 'stiff-leg-deadlift'],
  [/deficit deadlift|deadlift.*deficit/, 'deficit-deadlift'],
  [/romanian deadlift|\brdl\b/, 'romanian-deadlift'],
  [/sumo deadlift/, 'sumo-deadlift'],
  [/deadlift.*kettlebell|kettlebell deadlift/, 'kettlebell-deadlift'],
  [/trap bar|hex bar/, 'trap-bar-deadlift'],
  [/deadlift/, 'deadlift'],
  [/hack squat/, 'hack-squat'],
  [/pendulum squat/, 'pendulum-squat'],
  [/belt squat/, 'belt-squat'],
  [/(jump|jumping) squat|squat jump/, 'jump-squat'],
  [/pistol squat/, 'pistol-squat'],
  [/cossack/, 'cossack-squat'],
  [/sumo squat|plie squat/, 'sumo-squat'],
  [/wall sit/, 'wall-sit'],
  [/box squat/, 'box-squat'],
  [/zercher/, 'zercher-squat'],
  [/front squat/, 'front-squat'],
  [/goblet squat/, 'goblet-squat'],
  [/bulgarian|rear foot elevated/, 'bulgarian-split-squat'],
  [/split squat/, 'db-split-squat'],
  [/(single leg|one leg).*leg press|leg press.*(single leg|one leg)/, 'single-leg-press'],
  [/leg press/, 'leg-press'],
  [/sissy squat/, 'sissy-squat'],
  [/(air|bodyweight) squat/, 'bodyweight-squat'],
  [/\bsquat/, 'squat'],
  [/(lateral|side) lunge/, 'lateral-lunge'],
  [/curtsy/, 'curtsy-lunge'],
  [/reverse lunge/, 'reverse-lunge'],
  [/walking lunge/, 'walking-lunge'],
  [/lunge/, 'lunges'],
  [/step ?up/, 'step-up'],
  [/(single leg|one leg).*leg extension|leg extension.*single leg|single leg extension/, 'single-leg-extension'],
  [/leg extension/, 'leg-extension'],
  [/glute ham/, 'glute-ham-raise'],
  [/reverse nordic/, 'reverse-nordic'],
  [/nordic/, 'nordic-curl'],
  [/ball.*(leg|hamstring) curl|(leg|hamstring) curl.*ball/, 'ball-leg-curl'],
  [/standing leg curl|leg curl.*standing/, 'standing-leg-curl'],
  [/(single leg|one leg).*leg curl|single leg curl/, 'single-leg-curl'],
  [/lying leg curl|leg curl.*lying/, 'leg-curl-lying'],
  [/leg curl/, 'leg-curl-seated'],
  [/pull ?through/, 'pull-through'],
  [/(single leg|one leg).*hip thrust|hip thrust.*single leg/, 'single-leg-hip-thrust'],
  [/hip thrust.*machine|glute drive/, 'hip-thrust-machine'],
  [/hip thrust/, 'hip-thrust'],
  [/(single leg|one leg).*glute bridge|glute bridge.*single leg/, 'single-leg-glute-bridge'],
  [/glute bridge/, 'glute-bridge'],
  [/(glute )?kick ?back.*cable|cable (glute )?kick ?back/, 'cable-kickback'],
  [/glute kick ?back|glute machine/, 'glute-machine'],
  [/donkey kick/, 'donkey-kick'],
  [/fire hydrant/, 'fire-hydrant'],
  [/band(ed)? (lateral |side )?walk|(lateral|side) (band )?walk|monster walk/, 'band-walk'],
  [/copenhagen/, 'copenhagen-plank'],
  [/abduct.*cable|cable.*abduct/, 'cable-abduction'],
  [/adduct.*cable|cable.*adduct/, 'cable-adduction'],
  [/hip abduct|abductor/, 'abductor'],
  [/hip adduct|adductor/, 'adductor'],
  [/kettlebell swing/, 'kettlebell-swing'],
  // Rumpf
  [/pallof/, 'pallof-press'],
  [/shoulder tap/, 'plank-shoulder-tap'],
  [/heel (tap|touch)/, 'heel-taps'],
  [/flutter|scissor kick/, 'flutter-kicks'],
  [/(seated|bench) knee tuck/, 'bench-knee-tuck'],
  [/wood ?chop/, 'woodchopper'],
  [/dead ?bug/, 'dead-bug'],
  [/mountain climber/, 'mountain-climber'],
  [/decline (crunch|sit ?up)/, 'decline-situp'],
  [/cable crunch|crunch.*cable/, 'cable-crunch'],
  [/crunch.*machine|ab crunch machine/, 'ab-crunch'],
  [/bicycle crunch/, 'bicycle-crunch'],
  [/reverse crunch/, 'reverse-crunch'],
  [/\bsit ?up/, 'sit-up'],
  [/crunch/, 'crunch'],
  [/toes? to bar/, 'toes-to-bar'],
  [/\bv ?ups?\b/, 'v-up'],
  [/side bend/, 'db-side-bend'],
  [/hollow/, 'hollow-hold'],
  [/bird dog/, 'bird-dog'],
  [/landmine.*(rotation|twist|180)/, 'landmine-rotation'],
  [/hanging knee raise/, 'hanging-knee-raise'],
  [/hanging leg raise/, 'hanging-leg-raise'],
  [/captain|knee raise|parallel bars/, 'captains-chair'],
  [/leg raise/, 'lying-leg-raise'],
  [/ab wheel|rollout/, 'ab-wheel'],
  [/russian twist/, 'russian-twist'],
  [/side plank/, 'side-plank'],
  [/plank/, 'plank'],
  [/torso rotation|rotary torso/, 'rotary-torso'],
];

const SMITH: [RegExp, string][] = [
  [/shrug/, 'smith-shrug'],
  [/bulgarian|split squat/, 'smith-split-squat'],
  [/lunge/, 'smith-lunge'],
  [/hip thrust/, 'smith-hip-thrust'],
  [/deadlift|\brdl\b/, 'smith-rdl'],
  [/\brow\b/, 'smith-row'],
  [/squat/, 'smith-squat'],
  [/incline/, 'smith-incline-press'],
  [/bench/, 'smith-bench-press'],
  [/(shoulder|overhead) press/, 'smith-shoulder-press'],
  [/calf/, 'smith-calf-raise'],
];

/** Englischer Übungsname aus Hevy/Strong → Katalog-ID (oder undefined = als eigene Übung anlegen) */
export function matchExternal(name: string): string | undefined {
  // „(Bodyweight)“ fällt beim Vereinheitlichen weg, hier entscheidet es
  if (/^squat \(bodyweight\)/i.test(name)) return 'bodyweight-squat';
  const n = norm(name);
  if (/smith/.test(n)) return SMITH.find(([re]) => re.test(n))?.[1];
  const id = RULES.find(([re]) => re.test(n))?.[1];
  return id || undefined;
}

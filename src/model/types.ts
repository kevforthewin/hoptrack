import { tr } from '../i18n';
/**
 * Datenmodell von gym-tracker-pro.
 *
 * Zwei Arten von Tabellen:
 * - GETEILT (Katalog + Gyms + Geräte im Gym): alle Nutzer lesen, jeder darf ergänzen.
 * - PRIVAT (Trainings, Pläne, Notizen …): nur der eigene Nutzer (Row Level Security in Supabase).
 *
 * Jede Zeile hat eine Client-UUID, `updatedAt` (ms) und optional `deletedAt` (Soft-Delete) –
 * Grundlage für die Offline-Synchronisierung (Last-Write-Wins je Zeile).
 */

export type ExerciseType = 'weight_reps' | 'bodyweight' | 'time_distance';
export type Split = 'push' | 'pull' | 'legs' | 'other';
export type EquipmentKind = 'selectorized' | 'plate_loaded' | 'cable' | 'free_weight' | 'bodyweight' | 'cardio';

export interface Row {
  id: string;
  updatedAt: number;
  deletedAt?: number;
}

/* ------------------------------- GETEILT -------------------------------- */

export interface Manufacturer extends Row {
  name: string;
}

/** Gerätemodell eines Herstellers, z. B. „Hoist ROC-IT Chest Press“. */
export interface EquipmentModel extends Row {
  manufacturerId: string;
  name: string;
  /** Produktlinie, z. B. „Selection 700“, „ROC-IT“ */
  line?: string;
  kind: EquipmentKind;
  /** Übung, die dieses Modell typischerweise trainiert */
  exerciseId?: string;
  weightStepKg?: number;
  /** Modellnummer des Herstellers, z. B. „RS-2301“ */
  modelNumber?: string;
  /** Quelle (Produktseite des Herstellers) */
  sourceUrl?: string;
  /** aus Herstellerangaben übernommen (nicht generiert) */
  verified?: boolean;
  createdBy?: string;
}

/** Globale Übung, z. B. „Brustpresse“. */
export interface Exercise extends Row {
  name: string;
  type: ExerciseType;
  muscleGroup?: string;
  split: Split;
  /** Freihantel/Körpergewicht: Historie automatisch über alle Gyms */
  freeWeight?: boolean;
  /** einseitig: Sätze werden je Seite (links/rechts) erfasst */
  unilateral?: boolean;
  createdBy?: string;
}

export interface Gym extends Row {
  name: string;
  /** Kette, z. B. „McFit“, „FitX“ */
  chain?: string;
  address?: string;
  city?: string;
  district?: string;
  /** Urban-Sports-Club-Pakete, in denen das Gym enthalten ist (Stand siehe Katalog) */
  uscPlans?: string[];
  /** Fitnessstudio oder Functional-/CrossFit-Box */
  kind?: 'gym' | 'functional';
  /** Gerätehersteller im Gym (IDs), z. B. Matrix und Hoist – Geräteauswahl startet damit */
  brands?: string[];
  sourceUrl?: string;
  createdBy?: string;
}

/** Ein konkretes Gerät in einem Gym („Gerät X steht in Gym Y“). Geteilt. */
export interface GymMachine extends Row {
  gymId: string;
  exerciseId: string;
  modelId?: string;
  /** Anzeigename im Gym, z. B. „Brustpresse (Hoist, hinten links)“ */
  label: string;
  weightStepKg: number;
  /** Tatsächlich einstellbare Gewichte (kg, aufsteigend), optional */
  weightSteps?: number[];
  createdBy?: string;
}

/* -------------------------------- PRIVAT -------------------------------- */

export interface Owned extends Row {
  userId: string;
}

/** Gyms, die ich nutze */
export interface UserGym extends Owned {
  gymId: string;
  favorite?: boolean;
}

/** Eigene Notiz zu einem Gerät (Sitz 4, Pins 2 …); bei Free Weights zur Übung (`machineId` = „ex:…“, src/local/notes.ts) */
export interface MachineNote extends Owned {
  machineId: string;
  note: string;
  startWeightKg?: number;
  /** selbst eingestellte Gewichtsstufe – geht vor Gerätestufe und gelernten Stufen */
  stepKg?: number;
  /** „Gleiches Gerät wie …“ (nur für dich): Geräte mit demselben Schlüssel gelten als dasselbe Gerät in verschiedenen Gyms */
  linkKey?: string;
}

export interface Plan extends Owned {
  name: string;
  order: number;
  /** Deload-Woche alle N Wochen (leer = aus) */
  deloadEvery?: number;
}

export interface PlanDay extends Owned {
  planId: string;
  name: string;
  order: number;
}

export interface PlanDayExercise extends Owned {
  planDayId: string;
  exerciseId: string;
  order: number;
  sets: number;
  repMin: number;
  repMax: number;
  targetDurationSec?: number;
  targetDistanceM?: number;
  /** veraltet: Bewegungsplatz aus alten Vorlagen – wird beim Start einmalig in eine feste Übung umgewandelt (fixSlotEntries) */
  slotId?: string;
  /** Ersatz pro Gym: in diesem Gym statt `exerciseId` diese Übung (z. B. weil es das Gerät dort nicht gibt) */
  insteadIn?: Record<string, string>;
  /** Supersatz: abwechselnd mit der Übung direkt darüber */
  supersetWithPrev?: boolean;
  /** Gyms, in denen die Übung drankommt; ohne Angabe: in allen (siehe domain/gymPlan) */
  gyms?: string[];
  /** Gyms, in denen diese Übung nicht angezeigt wird (z. B. weil es dort kein passendes Gerät gibt) */
  skipGyms?: string[];
}

export interface Session extends Owned {
  gymId: string;
  planDayId?: string;
  startedAt: number;
  finishedAt?: number;
  /** Plan-Übung → im Training verwendetes Gerät (Mapping/Tausch) */
  machineFor?: Record<string, string>;
  /** Plan-Übung → in diesem Training stattdessen gemachte Übung (Ersatz im Gym oder nur heute) */
  exerciseFor?: Record<string, string>;
  /** „Heute nicht“ ausgeblendete Übungen (Einheiten-Schlüssel) */
  skipped?: string[];
  /** Vorzeitig beendete Übungen (Einheiten-Schlüssel): restliche geplante Sätze entfallen */
  endedEarly?: string[];
  /** Weggewischte geplante Sätze je Einheit (Schlüssel, bei einseitigen Übungen mit „:links“/„:rechts“) */
  droppedSets?: Record<string, number>;
  /** Automatisch ausgeblendete, aber zurückgeholte Übungen */
  shown?: string[];
  /** In einer Deload-Woche trainiert (leichter; zählt nicht für die Progression) */
  deload?: boolean;
  /** Eigene Reihenfolge der Plan-Übungen in diesem Training */
  order?: string[];
  notes?: string;
}

export type ExcludeReason = 'unsauber' | 'ersatz' | 'sonstiges';
export type SetType = 'drop' | 'failure';

export interface SetEntry extends Owned {
  sessionId: string;
  /** Gerät im Gym; leer bei Freihantel ohne konkretes Gerät */
  machineId?: string;
  exerciseId: string;
  setIndex: number;
  weightKg?: number;
  reps?: number;
  durationSec?: number;
  distanceM?: number;
  isWarmup: boolean;
  /** Satzart neben Aufwärmen: Drop-Satz oder bis zum Muskelversagen (nur Kennzeichnung) */
  setType?: SetType;
  excluded?: boolean;
  excludeReason?: ExcludeReason;
  /** Seite bei einseitigen Übungen */
  side?: 'links' | 'rechts';
  /** optional: wie viele Reps wären noch drin gewesen (0–3, 3 = „3 oder mehr“) */
  rir?: number;
  createdAt: number;
}

export interface BodyweightEntry extends Owned {
  date: string;
  weightKg: number;
}

export interface CardioEntry extends Owned {
  /** ISO yyyy-mm-dd */
  date: string;
  /** Schlüssel aus CARDIO_KINDS (oder freier Text aus Importen) */
  kind: string;
  durationMin: number;
  distanceKm?: number;
  kcal?: number;
  gymId?: string;
  /** gehört zu diesem Krafttraining (z. B. Aufwärmen auf dem Laufband) */
  sessionId?: string;
  createdAt?: number;
}

/** Cardio-Arten – bewusst eine kurze, feste Liste */
export const CARDIO_KINDS = [
  { id: 'treadmill', label: tr('Laufband'), distance: true },
  { id: 'run', label: tr('Laufen draußen'), distance: true },
  { id: 'bike', label: tr('Ergometer'), distance: true },
  { id: 'cycling', label: tr('Radfahren'), distance: true },
  { id: 'cross-trainer', label: tr('Crosstrainer'), distance: false },
  { id: 'rower', label: tr('Rudergerät'), distance: true },
  { id: 'stairs', label: tr('Stepper'), distance: false },
  { id: 'skierg', label: tr('SkiErg'), distance: true },
  { id: 'jump-rope', label: tr('Seilspringen'), distance: false },
  { id: 'swim', label: tr('Schwimmen'), distance: true },
  { id: 'walk', label: tr('Gehen'), distance: true },
  { id: 'other', label: tr('Sonstiges'), distance: false },
] as const;

export function cardioKind(kind: string) {
  return CARDIO_KINDS.find((k) => k.id === kind) ?? { id: kind, label: kind, distance: true };
}

/** Cardio-Übungen gehören nicht in Kraft-Auswahllisten (dafür gibt es Cardio-Einträge) */
export const isCardioExercise = (e: { muscleGroup?: string }) => e.muscleGroup === 'Cardio';

/** Tabellen-Namen (lokal = remote, remote in snake_case) */
export const SHARED_TABLES = ['manufacturers', 'equipmentModels', 'exercises', 'gyms', 'gymMachines'] as const;
export const PRIVATE_TABLES = ['userGyms', 'machineNotes', 'plans', 'planDays', 'planDayExercises', 'sessions', 'sets', 'bodyweights', 'cardio'] as const;
export type SharedTable = (typeof SHARED_TABLES)[number];
export type PrivateTable = (typeof PRIVATE_TABLES)[number];
export type SyncTable = SharedTable | PrivateTable;

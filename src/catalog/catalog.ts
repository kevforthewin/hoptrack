/**
 * Startkatalog: Übungen, Hersteller und Gerätemodelle.
 * Hoist, Matrix, Hammer Strength und Life Fitness: geprüfte Modelle von den Herstellerseiten.
 * Übrige Hersteller: noch generiert aus typischen Gerätetypen (wird schrittweise ersetzt).
 * Nutzer ergänzen fehlende Modelle in der App. IDs sind stabil (werden in Supabase gleich geseedet).
 */
import type { EquipmentKind, EquipmentModel, Exercise, ExerciseType, Gym, Manufacturer, Split } from '../model/types';
import { shortLine } from '../components/ExerciseName';
import { exerciseForProduct, kindForLine } from './mapModels';
import { VERIFIED_MODELS } from './verifiedModels';
import { USC_KOELN_GYMS } from './uscKoeln';

const T0 = 0; // Katalog-Zeilen: updatedAt 0 → jede Nutzer-Änderung gewinnt

type Ex = [id: string, name: string, type: ExerciseType, muscle: string, split: Split, free?: boolean];

const EXERCISES: Ex[] = [
  // Push
  ['chest-press', 'Brustpresse', 'weight_reps', 'Brust', 'push'],
  ['incline-chest-press', 'Schrägbankpresse (Maschine)', 'weight_reps', 'Brust', 'push'],
  ['decline-chest-press', 'Negativ-Brustpresse (Maschine)', 'weight_reps', 'Brust', 'push'],
  ['dip-machine', 'Dips (Maschine)', 'weight_reps', 'Trizeps', 'push'],
  ['butterfly', 'Butterfly', 'weight_reps', 'Brust', 'push'],
  ['cable-fly', 'Kabelzug Fliegende', 'weight_reps', 'Brust', 'push'],
  ['bench-press', 'Bankdrücken (Langhantel)', 'weight_reps', 'Brust', 'push', true],
  ['incline-bench-press', 'Schrägbankdrücken (Langhantel)', 'weight_reps', 'Brust', 'push', true],
  ['db-bench-press', 'Bankdrücken (Kurzhantel)', 'weight_reps', 'Brust', 'push', true],
  ['db-incline-press', 'Schrägbankdrücken (Kurzhantel)', 'weight_reps', 'Brust', 'push', true],
  ['dips', 'Dips', 'bodyweight', 'Brust', 'push', true],
  ['shoulder-press', 'Schulterpresse', 'weight_reps', 'Schultern', 'push'],
  ['db-shoulder-press', 'Schulterdrücken (Kurzhantel)', 'weight_reps', 'Schultern', 'push', true],
  ['lateral-raise-machine', 'Seitheben (Maschine)', 'weight_reps', 'Schultern', 'push'],
  ['db-lateral-raise', 'Seitheben (Kurzhantel)', 'weight_reps', 'Schultern', 'push', true],
  ['cable-lateral-raise', 'Seitheben (Kabel)', 'weight_reps', 'Schultern', 'push'],
  ['triceps-press', 'Trizepsdrücken (Maschine)', 'weight_reps', 'Trizeps', 'push'],
  ['triceps-pushdown', 'Trizepsdrücken (Kabel)', 'weight_reps', 'Trizeps', 'push'],
  ['overhead-triceps', 'Überkopf-Trizeps (Kabel)', 'weight_reps', 'Trizeps', 'push'],
  // Pull
  ['lat-pulldown', 'Latzug', 'weight_reps', 'Rücken', 'pull'],
  ['seated-row', 'Rudern sitzend (Maschine)', 'weight_reps', 'Rücken', 'pull'],
  ['cable-row', 'Rudern (Kabel)', 'weight_reps', 'Rücken', 'pull'],
  ['t-bar-row', 'T-Bar-Rudern', 'weight_reps', 'Rücken', 'pull'],
  ['high-row', 'Rudern von oben (High Row)', 'weight_reps', 'Rücken', 'pull'],
  ['db-row', 'Kurzhantelrudern', 'weight_reps', 'Rücken', 'pull', true],
  ['pullup', 'Klimmzüge', 'bodyweight', 'Rücken', 'pull', true],
  ['assisted-pullup', 'Klimmzüge (unterstützt)', 'weight_reps', 'Rücken', 'pull'],
  ['pullover', 'Pullover (Maschine)', 'weight_reps', 'Rücken', 'pull'],
  ['reverse-fly', 'Reverse Butterfly', 'weight_reps', 'Hintere Schulter', 'pull'],
  ['face-pull', 'Face Pulls', 'weight_reps', 'Hintere Schulter', 'pull'],
  ['back-extension', 'Rückenstrecker', 'weight_reps', 'Unterer Rücken', 'pull'],
  ['biceps-curl-machine', 'Bizepscurl (Maschine)', 'weight_reps', 'Bizeps', 'pull'],
  ['db-curl', 'Bizepscurl (Kurzhantel)', 'weight_reps', 'Bizeps', 'pull', true],
  ['hammer-curl', 'Hammercurl', 'weight_reps', 'Bizeps', 'pull', true],
  ['cable-curl', 'Bizepscurl (Kabel)', 'weight_reps', 'Bizeps', 'pull'],
  ['shrug', 'Shrugs', 'weight_reps', 'Nacken', 'pull', true],
  ['shrug-machine', 'Shrugs (Maschine)', 'weight_reps', 'Nacken', 'pull'],
  ['external-rotation', 'Außenrotation (Kabel)', 'weight_reps', 'Rotatorenmanschette', 'pull'],
  ['ez-curl', 'SZ-Curls', 'weight_reps', 'Bizeps', 'pull', true],
  // Legs
  ['leg-press', 'Beinpresse', 'weight_reps', 'Beine', 'legs'],
  ['hack-squat', 'Hackenschmidt', 'weight_reps', 'Beine', 'legs'],
  ['pendulum-squat', 'Pendel-Kniebeuge', 'weight_reps', 'Beine', 'legs'],
  ['belt-squat', 'Gürtel-Kniebeuge (Belt Squat)', 'weight_reps', 'Beine', 'legs'],
  ['squat', 'Kniebeuge (Langhantel)', 'weight_reps', 'Beine', 'legs', true],
  ['smith-squat', 'Kniebeuge (Multipresse)', 'weight_reps', 'Beine', 'legs'],
  ['leg-extension', 'Beinstrecker', 'weight_reps', 'Quadrizeps', 'legs'],
  ['leg-curl-seated', 'Beinbeuger sitzend', 'weight_reps', 'Beinbeuger', 'legs'],
  ['leg-curl-lying', 'Beinbeuger liegend', 'weight_reps', 'Beinbeuger', 'legs'],
  ['romanian-deadlift', 'Rumänisches Kreuzheben', 'weight_reps', 'Beinbeuger', 'legs', true],
  ['deadlift', 'Kreuzheben', 'weight_reps', 'Rücken', 'legs', true],
  ['hip-thrust', 'Hip Thrust', 'weight_reps', 'Gesäß', 'legs'],
  ['glute-machine', 'Gesäßmaschine', 'weight_reps', 'Gesäß', 'legs'],
  ['abductor', 'Abduktoren', 'weight_reps', 'Abduktoren', 'legs'],
  ['adductor', 'Adduktoren', 'weight_reps', 'Adduktoren', 'legs'],
  ['calf-raise', 'Wadenheben', 'weight_reps', 'Waden', 'legs'],
  ['seated-calf-raise', 'Wadenheben sitzend', 'weight_reps', 'Waden', 'legs'],
  ['lunges', 'Ausfallschritte', 'weight_reps', 'Beine', 'legs', true],
  // Rumpf
  ['ab-crunch', 'Bauchmaschine', 'weight_reps', 'Bauch', 'other'],
  ['rotary-torso', 'Rotationsmaschine', 'weight_reps', 'Bauch', 'other'],
  ['hanging-leg-raise', 'Beinheben hängend', 'bodyweight', 'Bauch', 'other', true],
  ['plank', 'Unterarmstütz', 'time_distance', 'Bauch', 'other', true],
  // Erweiterung 2026-12: häufige Übungen aus anderen Apps (auch für den Import aus Hevy/Strong)
  ['smith-bench-press', 'Bankdrücken (Multipresse)', 'weight_reps', 'Brust', 'push'],
  ['smith-incline-press', 'Schrägbankdrücken (Multipresse)', 'weight_reps', 'Brust', 'push'],
  ['close-grip-bench-press', 'Enges Bankdrücken', 'weight_reps', 'Trizeps', 'push', true],
  ['decline-bench-press', 'Negativ-Bankdrücken (Langhantel)', 'weight_reps', 'Brust', 'push', true],
  ['push-up', 'Liegestütze', 'bodyweight', 'Brust', 'push', true],
  ['db-fly', 'Fliegende (Kurzhantel)', 'weight_reps', 'Brust', 'push', true],
  ['overhead-press', 'Schulterdrücken stehend (Langhantel)', 'weight_reps', 'Schultern', 'push', true],
  ['arnold-press', 'Arnold Press', 'weight_reps', 'Schultern', 'push', true],
  ['smith-shoulder-press', 'Schulterdrücken (Multipresse)', 'weight_reps', 'Schultern', 'push'],
  ['db-front-raise', 'Frontheben (Kurzhantel)', 'weight_reps', 'Schultern', 'push', true],
  ['upright-row', 'Aufrechtes Rudern', 'weight_reps', 'Schultern', 'push', true],
  ['skullcrusher', 'French Press (SZ-Stange)', 'weight_reps', 'Trizeps', 'push', true],
  ['db-overhead-triceps', 'Trizepsdrücken über Kopf (Kurzhantel)', 'weight_reps', 'Trizeps', 'push', true],
  ['triceps-kickback', 'Trizeps-Kickbacks (Kurzhantel)', 'weight_reps', 'Trizeps', 'push', true],
  ['bench-dips', 'Dips an der Bank', 'bodyweight', 'Trizeps', 'push', true],
  ['barbell-row', 'Langhantelrudern', 'weight_reps', 'Rücken', 'pull', true],
  ['chin-up', 'Klimmzüge (Untergriff)', 'bodyweight', 'Rücken', 'pull', true],
  ['straight-arm-pulldown', 'Überzüge am Kabel', 'weight_reps', 'Rücken', 'pull'],
  ['inverted-row', 'Rudern am Körper (Stange)', 'bodyweight', 'Rücken', 'pull', true],
  ['rear-delt-fly-db', 'Reverse Flys (Kurzhantel)', 'weight_reps', 'Hintere Schulter', 'pull', true],
  ['barbell-curl', 'Bizepscurl (Langhantel)', 'weight_reps', 'Bizeps', 'pull', true],
  ['preacher-curl', 'Scott-Curls (SZ-Stange)', 'weight_reps', 'Bizeps', 'pull', true],
  ['incline-db-curl', 'Schrägbank-Curls (Kurzhantel)', 'weight_reps', 'Bizeps', 'pull', true],
  ['concentration-curl', 'Konzentrationscurls', 'weight_reps', 'Bizeps', 'pull', true],
  ['front-squat', 'Frontkniebeuge', 'weight_reps', 'Beine', 'legs', true],
  ['goblet-squat', 'Goblet Squat', 'weight_reps', 'Beine', 'legs', true],
  ['bulgarian-split-squat', 'Bulgarische Kniebeuge', 'weight_reps', 'Beine', 'legs', true],
  ['step-up', 'Step-ups', 'weight_reps', 'Beine', 'legs', true],
  ['db-rdl', 'Rumänisches Kreuzheben (Kurzhantel)', 'weight_reps', 'Beinbeuger', 'legs', true],
  ['sumo-deadlift', 'Kreuzheben (Sumo)', 'weight_reps', 'Gesäß', 'legs', true],
  ['trap-bar-deadlift', 'Kreuzheben (Trap Bar)', 'weight_reps', 'Beine', 'legs', true],
  ['glute-bridge', 'Glute Bridge', 'bodyweight', 'Gesäß', 'legs', true],
  ['cable-kickback', 'Gesäß-Kickbacks (Kabel)', 'weight_reps', 'Gesäß', 'legs'],
  ['kettlebell-swing', 'Kettlebell Swings', 'weight_reps', 'Gesäß', 'legs', true],
  ['crunch', 'Crunches', 'bodyweight', 'Bauch', 'other', true],
  ['cable-crunch', 'Crunches (Kabel)', 'weight_reps', 'Bauch', 'other'],
  ['lying-leg-raise', 'Beinheben liegend', 'bodyweight', 'Bauch', 'other', true],
  ['captains-chair', 'Beinheben (Dip-Station)', 'bodyweight', 'Bauch', 'other', true],
  ['ab-wheel', 'Bauchroller', 'bodyweight', 'Bauch', 'other', true],
  ['russian-twist', 'Russian Twists', 'weight_reps', 'Bauch', 'other', true],
  ['side-plank', 'Seitstütz', 'time_distance', 'Bauch', 'other', true],
  // Erweiterung 2026-12 (2): häufige Lücken – Kabel-Varianten, Einbeiniges, Core
  ['cable-chest-press', 'Brustpresse (Kabel)', 'weight_reps', 'Brust', 'push'],
  ['low-cable-fly', 'Kabelzug Fliegende von unten', 'weight_reps', 'Brust', 'push'],
  ['landmine-press', 'Landmine Press', 'weight_reps', 'Schultern', 'push', true],
  ['cable-front-raise', 'Frontheben (Kabel)', 'weight_reps', 'Schultern', 'push'],
  ['y-raise', 'Y-Raises (Kurzhantel)', 'weight_reps', 'Schultern', 'push', true],
  ['single-arm-pushdown', 'Trizepsdrücken einarmig (Kabel)', 'weight_reps', 'Trizeps', 'push'],
  ['single-arm-cable-row', 'Rudern einarmig (Kabel)', 'weight_reps', 'Rücken', 'pull'],
  ['chest-supported-row', 'Brustgestütztes Rudern (Kurzhantel)', 'weight_reps', 'Rücken', 'pull', true],
  ['iso-row', 'Rudern einarmig (Maschine)', 'weight_reps', 'Rücken', 'pull'],
  ['close-grip-pulldown', 'Latzug eng (Untergriff)', 'weight_reps', 'Rücken', 'pull'],
  ['pendlay-row', 'Pendlay-Rudern', 'weight_reps', 'Rücken', 'pull', true],
  ['rack-pull', 'Rack Pull', 'weight_reps', 'Rücken', 'pull', true],
  ['cable-reverse-fly', 'Reverse Flys (Kabel)', 'weight_reps', 'Hintere Schulter', 'pull'],
  ['spider-curl', 'Spider Curls', 'weight_reps', 'Bizeps', 'pull', true],
  ['bayesian-curl', 'Bizepscurl hinter dem Körper (Kabel)', 'weight_reps', 'Bizeps', 'pull'],
  ['rope-hammer-curl', 'Hammercurl am Seil', 'weight_reps', 'Bizeps', 'pull'],
  ['reverse-curl', 'Reverse Curls', 'weight_reps', 'Bizeps', 'pull', true],
  ['good-morning', 'Good Mornings', 'weight_reps', 'Beinbeuger', 'legs', true],
  ['reverse-hyper', 'Reverse Hyperextension', 'weight_reps', 'Gesäß', 'legs'],
  ['standing-leg-curl', 'Beinbeuger stehend', 'weight_reps', 'Beinbeuger', 'legs'],
  ['nordic-curl', 'Nordic Curls', 'bodyweight', 'Beinbeuger', 'legs', true],
  ['single-leg-press', 'Beinpresse einbeinig', 'weight_reps', 'Beine', 'legs'],
  ['leg-press-calf-raise', 'Wadenheben an der Beinpresse', 'weight_reps', 'Waden', 'legs'],
  ['sissy-squat', 'Sissy Squats', 'bodyweight', 'Quadrizeps', 'legs', true],
  ['pull-through', 'Pull Through (Kabel)', 'weight_reps', 'Gesäß', 'legs'],
  ['single-leg-rdl', 'Einbeiniges Kreuzheben (Kurzhantel)', 'weight_reps', 'Beinbeuger', 'legs', true],
  ['reverse-lunge', 'Ausfallschritte rückwärts', 'weight_reps', 'Beine', 'legs', true],
  ['walking-lunge', 'Ausfallschritte gehend', 'weight_reps', 'Beine', 'legs', true],
  ['cable-abduction', 'Abduktion (Kabel)', 'weight_reps', 'Abduktoren', 'legs'],
  ['pallof-press', 'Pallof Press', 'weight_reps', 'Bauch', 'other'],
  ['woodchopper', 'Holzhacker (Kabel)', 'weight_reps', 'Bauch', 'other'],
  ['dead-bug', 'Dead Bugs', 'bodyweight', 'Bauch', 'other', true],
  ['mountain-climber', 'Mountain Climbers', 'bodyweight', 'Bauch', 'other', true],
  ['decline-situp', 'Sit-ups (Negativbank)', 'bodyweight', 'Bauch', 'other', true],
  // Erweiterung 2026-12 (3): 80 weitere Übungen – was in Studios sonst noch gemacht wird
  ['db-incline-fly', 'Schrägbank-Fliegende (Kurzhantel)', 'weight_reps', 'Brust', 'push', true],
  ['db-decline-press', 'Negativ-Bankdrücken (Kurzhantel)', 'weight_reps', 'Brust', 'push', true],
  ['floor-press', 'Floor Press', 'weight_reps', 'Brust', 'push', true],
  ['cable-bench-fly', 'Fliegende auf der Bank (Kabel)', 'weight_reps', 'Brust', 'push'],
  ['high-cable-fly', 'Kabelzug Fliegende von oben', 'weight_reps', 'Brust', 'push'],
  ['feet-elevated-push-up', 'Liegestütze (Füße erhöht)', 'bodyweight', 'Brust', 'push', true],
  ['hands-elevated-push-up', 'Liegestütze (Hände erhöht)', 'bodyweight', 'Brust', 'push', true],
  ['db-pullover', 'Überzüge (Kurzhantel)', 'weight_reps', 'Brust', 'push', true],
  // Rücken
  ['neutral-pulldown', 'Latzug (neutraler Griff)', 'weight_reps', 'Rücken', 'pull'],
  ['single-arm-pulldown', 'Latzug einarmig', 'weight_reps', 'Rücken', 'pull'],
  ['neutral-pullup', 'Klimmzüge (neutraler Griff)', 'bodyweight', 'Rücken', 'pull', true],
  ['band-pullup', 'Klimmzüge (mit Band)', 'bodyweight', 'Rücken', 'pull', true],
  ['underhand-barbell-row', 'Langhantelrudern (Untergriff)', 'weight_reps', 'Rücken', 'pull', true],
  ['smith-row', 'Rudern (Multipresse)', 'weight_reps', 'Rücken', 'pull'],
  ['chest-supported-t-bar-row', 'T-Bar-Rudern (mit Brustpolster)', 'weight_reps', 'Rücken', 'pull'],
  ['meadows-row', 'Meadows Row', 'weight_reps', 'Rücken', 'pull', true],
  ['wide-cable-row', 'Rudern weit (Kabel)', 'weight_reps', 'Rücken', 'pull'],
  // Schultern
  ['db-seated-lateral-raise', 'Seitheben sitzend (Kurzhantel)', 'weight_reps', 'Schultern', 'push', true],
  ['db-incline-lateral-raise', 'Seitheben auf der Schrägbank (Kurzhantel)', 'weight_reps', 'Schultern', 'push', true],
  ['seated-overhead-press', 'Schulterdrücken sitzend (Langhantel)', 'weight_reps', 'Schultern', 'push', true],
  ['db-standing-shoulder-press', 'Schulterdrücken stehend (Kurzhantel)', 'weight_reps', 'Schultern', 'push', true],
  ['plate-front-raise', 'Frontheben (Scheibe)', 'weight_reps', 'Schultern', 'push', true],
  ['cable-upright-row', 'Aufrechtes Rudern (Kabel)', 'weight_reps', 'Schultern', 'push'],
  ['cable-y-raise', 'Y-Raises (Kabel)', 'weight_reps', 'Schultern', 'push'],
  ['push-press', 'Push Press', 'weight_reps', 'Schultern', 'push', true],
  ['internal-rotation', 'Innenrotation (Kabel)', 'weight_reps', 'Schultern', 'push'],
  // Bizeps
  ['cross-body-hammer-curl', 'Cross-Body Hammercurl', 'weight_reps', 'Bizeps', 'pull', true],
  ['db-preacher-curl', 'Scott-Curls einarmig (Kurzhantel)', 'weight_reps', 'Bizeps', 'pull', true],
  ['cable-preacher-curl', 'Scott-Curls (Kabel)', 'weight_reps', 'Bizeps', 'pull'],
  ['single-arm-cable-curl', 'Bizepscurl einarmig (Kabel)', 'weight_reps', 'Bizeps', 'pull'],
  ['high-cable-curl', 'Hohe Kabelcurls', 'weight_reps', 'Bizeps', 'pull'],
  ['incline-hammer-curl', 'Schrägbank-Hammercurl', 'weight_reps', 'Bizeps', 'pull', true],
  ['db-zottman-curl', 'Zottman Curls', 'weight_reps', 'Bizeps', 'pull', true],
  ['drag-curl', 'Drag Curls', 'weight_reps', 'Bizeps', 'pull', true],
  // Trizeps
  ['rope-pushdown', 'Trizepsdrücken am Seil', 'weight_reps', 'Trizeps', 'push'],
  ['reverse-grip-pushdown', 'Trizepsdrücken Untergriff (Kabel)', 'weight_reps', 'Trizeps', 'push'],
  ['ez-overhead-triceps', 'Überkopf-Trizeps (SZ-Stange)', 'weight_reps', 'Trizeps', 'push', true],
  ['single-arm-overhead-triceps', 'Überkopf-Trizeps einarmig (Kabel)', 'weight_reps', 'Trizeps', 'push'],
  ['cable-triceps-kickback', 'Trizeps-Kickbacks (Kabel)', 'weight_reps', 'Trizeps', 'push'],
  ['db-skullcrusher', 'French Press (Kurzhantel)', 'weight_reps', 'Trizeps', 'push', true],
  ['jm-press', 'JM Press', 'weight_reps', 'Trizeps', 'push', true],
  ['close-grip-push-up', 'Enge Liegestütze', 'bodyweight', 'Trizeps', 'push', true],
  // Unterarme und Griff
  ['wrist-curl', 'Handgelenk-Curls', 'weight_reps', 'Unterarme', 'pull', true],
  ['reverse-wrist-curl', 'Handgelenk-Curls (Obergriff)', 'weight_reps', 'Unterarme', 'pull', true],
  ['farmers-walk', 'Farmers Walk', 'time_distance', 'Unterarme', 'pull', true],
  ['dead-hang', 'Dead Hang', 'time_distance', 'Unterarme', 'pull', true],
  // Beine und Gesäß
  ['bodyweight-squat', 'Kniebeuge (Körpergewicht)', 'bodyweight', 'Beine', 'legs', true],
  ['box-squat', 'Box Squat', 'weight_reps', 'Beine', 'legs', true],
  ['zercher-squat', 'Zercher Squat', 'weight_reps', 'Beine', 'legs', true],
  ['db-split-squat', 'Split Squat (Kurzhantel)', 'weight_reps', 'Beine', 'legs', true],
  ['smith-split-squat', 'Bulgarische Kniebeuge (Multipresse)', 'weight_reps', 'Beine', 'legs'],
  ['lateral-lunge', 'Ausfallschritte seitlich', 'weight_reps', 'Beine', 'legs', true],
  ['smith-lunge', 'Ausfallschritte (Multipresse)', 'weight_reps', 'Beine', 'legs'],
  ['single-leg-extension', 'Beinstrecker einbeinig', 'weight_reps', 'Quadrizeps', 'legs'],
  ['single-leg-curl', 'Beinbeuger einbeinig', 'weight_reps', 'Beinbeuger', 'legs'],
  ['stiff-leg-deadlift', 'Kreuzheben mit gestreckten Beinen', 'weight_reps', 'Beinbeuger', 'legs', true],
  ['smith-rdl', 'Rumänisches Kreuzheben (Multipresse)', 'weight_reps', 'Beinbeuger', 'legs'],
  ['deficit-deadlift', 'Defizit-Kreuzheben', 'weight_reps', 'Rücken', 'legs', true],
  ['glute-ham-raise', 'Glute Ham Raise', 'bodyweight', 'Beinbeuger', 'legs', true],
  ['single-leg-hip-thrust', 'Hip Thrust einbeinig', 'bodyweight', 'Gesäß', 'legs', true],
  ['smith-hip-thrust', 'Hip Thrust (Multipresse)', 'weight_reps', 'Gesäß', 'legs'],
  ['cable-adduction', 'Adduktion (Kabel)', 'weight_reps', 'Adduktoren', 'legs'],
  ['smith-calf-raise', 'Wadenheben (Multipresse)', 'weight_reps', 'Waden', 'legs'],
  ['single-leg-calf-raise', 'Wadenheben einbeinig', 'bodyweight', 'Waden', 'legs', true],
  // Bauch
  ['sit-up', 'Sit-ups', 'bodyweight', 'Bauch', 'other', true],
  ['reverse-crunch', 'Reverse Crunches', 'bodyweight', 'Bauch', 'other', true],
  ['bicycle-crunch', 'Bicycle Crunches', 'bodyweight', 'Bauch', 'other', true],
  ['hanging-knee-raise', 'Knieheben hängend', 'bodyweight', 'Bauch', 'other', true],
  ['toes-to-bar', 'Toes to Bar', 'bodyweight', 'Bauch', 'other', true],
  ['v-up', 'V-ups', 'bodyweight', 'Bauch', 'other', true],
  ['db-side-bend', 'Seitbeugen (Kurzhantel)', 'weight_reps', 'Bauch', 'other', true],
  ['hollow-hold', 'Hollow Hold', 'time_distance', 'Bauch', 'other', true],
  ['bird-dog', 'Bird Dog', 'bodyweight', 'Bauch', 'other', true],
  ['landmine-rotation', 'Landmine-Rotationen', 'weight_reps', 'Bauch', 'other', true],
  // Ganzkörper
  ['power-clean', 'Power Clean', 'weight_reps', 'Beinbeuger', 'other', true],
  ['thruster', 'Thruster', 'weight_reps', 'Beine', 'other', true],
  ['turkish-get-up', 'Turkish Get-up', 'weight_reps', 'Schultern', 'other', true],
  ['burpee', 'Burpees', 'bodyweight', 'Beine', 'other', true],
  ['box-jump', 'Box Jumps', 'bodyweight', 'Beine', 'other', true],
  ['sled-push', 'Schlitten schieben', 'time_distance', 'Beine', 'other'],
  // Erweiterung 2026-12 (4): 48 weitere, jede mit eigener 3D-Bewegung – Waden, Nacken, Unterarme, Adduktoren, Abduktoren, Unterer Rücken und Studio-Klassiker
  ['incline-cable-fly', 'Schrägbank-Fliegende (Kabel)', 'weight_reps', 'Brust', 'push'],
  ['db-squeeze-press', 'Squeeze Press (Kurzhantel)', 'weight_reps', 'Brust', 'push', true],
  ['knee-push-up', 'Liegestütze auf Knien', 'bodyweight', 'Brust', 'push', true],
  ['assisted-dip', 'Dips (unterstützt)', 'weight_reps', 'Brust', 'push'],
  // Rücken
  ['db-bent-over-row', 'Vorgebeugtes Rudern (Kurzhantel)', 'weight_reps', 'Rücken', 'pull', true],
  ['renegade-row', 'Renegade Rows', 'weight_reps', 'Rücken', 'pull', true],
  ['superman', 'Superman', 'bodyweight', 'Unterer Rücken', 'pull', true],
  ['back-extension-machine', 'Rückenstrecker (Maschine)', 'weight_reps', 'Unterer Rücken', 'pull'],
  // Schultern und Nacken
  ['single-arm-db-press', 'Schulterdrücken einarmig (Kurzhantel)', 'weight_reps', 'Schultern', 'push', true],
  ['pike-push-up', 'Pike Push-ups', 'bodyweight', 'Schultern', 'push', true],
  ['battle-ropes', 'Battle Ropes', 'time_distance', 'Schultern', 'other'],
  ['incline-reverse-fly', 'Reverse Flys auf der Schrägbank', 'weight_reps', 'Hintere Schulter', 'pull', true],
  ['barbell-shrug', 'Shrugs (Langhantel)', 'weight_reps', 'Nacken', 'pull', true],
  ['smith-shrug', 'Shrugs (Multipresse)', 'weight_reps', 'Nacken', 'pull'],
  ['trap-bar-shrug', 'Shrugs (Trap Bar)', 'weight_reps', 'Nacken', 'pull', true],
  // Arme
  ['cross-cable-triceps', 'Trizepsdrücken über Kreuz (Kabel)', 'weight_reps', 'Trizeps', 'push'],
  ['cable-reverse-curl', 'Reverse Curls (Kabel)', 'weight_reps', 'Bizeps', 'pull'],
  ['behind-back-wrist-curl', 'Handgelenk-Curls hinter dem Rücken', 'weight_reps', 'Unterarme', 'pull', true],
  // Beine
  ['sumo-squat', 'Sumo-Kniebeuge (Kurzhantel)', 'weight_reps', 'Beine', 'legs', true],
  ['pistol-squat', 'Pistol Squats', 'bodyweight', 'Beine', 'legs', true],
  ['jump-squat', 'Sprungkniebeugen', 'bodyweight', 'Beine', 'legs', true],
  ['wall-sit', 'Wandsitz', 'time_distance', 'Quadrizeps', 'legs', true],
  ['reverse-nordic', 'Reverse Nordics', 'bodyweight', 'Quadrizeps', 'legs', true],
  ['ball-leg-curl', 'Beinbeuger mit Gymnastikball', 'bodyweight', 'Beinbeuger', 'legs', true],
  ['cossack-squat', 'Cossack Squats', 'bodyweight', 'Adduktoren', 'legs', true],
  ['copenhagen-plank', 'Copenhagen Plank', 'bodyweight', 'Adduktoren', 'legs', true],
  // Gesäß und Abduktoren
  ['kettlebell-deadlift', 'Kreuzheben (Kettlebell)', 'weight_reps', 'Gesäß', 'legs', true],
  ['curtsy-lunge', 'Curtsy Lunges', 'weight_reps', 'Gesäß', 'legs', true],
  ['hip-thrust-machine', 'Hip Thrust (Maschine)', 'weight_reps', 'Gesäß', 'legs'],
  ['single-leg-glute-bridge', 'Glute Bridge einbeinig', 'bodyweight', 'Gesäß', 'legs', true],
  ['donkey-kick', 'Donkey Kicks', 'bodyweight', 'Gesäß', 'legs', true],
  ['fire-hydrant', 'Fire Hydrants', 'bodyweight', 'Abduktoren', 'legs', true],
  ['band-walk', 'Seitliche Schritte mit Band', 'bodyweight', 'Abduktoren', 'legs', true],
  // Waden
  ['donkey-calf-raise', 'Wadenheben vorgebeugt (Maschine)', 'weight_reps', 'Waden', 'legs'],
  ['db-calf-raise', 'Wadenheben (Kurzhantel)', 'weight_reps', 'Waden', 'legs', true],
  // Bauch
  ['flutter-kicks', 'Flutter Kicks', 'bodyweight', 'Bauch', 'other', true],
  ['heel-taps', 'Heel Taps', 'bodyweight', 'Bauch', 'other', true],
  ['plank-shoulder-tap', 'Shoulder Taps', 'bodyweight', 'Bauch', 'other', true],
  ['bench-knee-tuck', 'Knieanziehen auf der Bank', 'bodyweight', 'Bauch', 'other', true],
  ['low-woodchopper', 'Holzhacker von unten (Kabel)', 'weight_reps', 'Bauch', 'other'],
  ['suitcase-carry', 'Suitcase Carry', 'time_distance', 'Bauch', 'other', true],
  // Ganzkörper
  ['medball-slam', 'Medball Slams', 'weight_reps', 'Bauch', 'other', true],
  ['wall-ball', 'Wall Balls', 'weight_reps', 'Beine', 'other', true],
  ['high-knees', 'Kniehebelauf', 'bodyweight', 'Quadrizeps', 'other', true],
  ['jumping-jacks', 'Hampelmänner', 'bodyweight', 'Waden', 'other', true],
  // Cardio
  ['treadmill', 'Laufband', 'time_distance', 'Cardio', 'other'],
  ['bike', 'Ergometer', 'time_distance', 'Cardio', 'other'],
  ['cross-trainer', 'Crosstrainer', 'time_distance', 'Cardio', 'other'],
  ['rower', 'Rudergerät', 'time_distance', 'Cardio', 'other'],
  ['stair-climber', 'Stepper / Treppe', 'time_distance', 'Cardio', 'other'],
  ['air-bike', 'Air Bike', 'time_distance', 'Cardio', 'other'],
  ['ski-erg', 'SkiErg', 'time_distance', 'Cardio', 'other'],
  ['jump-rope', 'Seilspringen', 'time_distance', 'Cardio', 'other'],
];

export const CATALOG_EXERCISES: Exercise[] = EXERCISES.map(([id, name, type, muscleGroup, split, free]) => ({
  id,
  name,
  type,
  muscleGroup,
  split,
  freeWeight: free || undefined,
  updatedAt: T0,
}));

/** Geräteart für die Vorliebe Maschine/Freihantel (Kabelzug zählt zu Maschinen) */
export const gearKindOf = (id: string): 'free' | 'body' | 'machine' => {
  const e = CATALOG_EXERCISES.find((x) => x.id === id);
  return e?.type === 'bodyweight' ? 'body' : e?.freeWeight ? 'free' : 'machine';
};

/** Angaben für den Plan-Baukasten (domain/planBuilder.ts) */
export const planCatalog = { kind: gearKindOf, muscle: (id: string) => CATALOG_EXERCISES.find((e) => e.id === id)?.muscleGroup };

type Mf = [id: string, name: string];
const MANUFACTURERS: Mf[] = [
  ['technogym', 'Technogym'],
  ['matrix', 'Matrix'],
  ['life-fitness', 'Life Fitness'],
  ['hammer-strength', 'Hammer Strength'],
  ['precor', 'Precor'],
  ['gym80', 'gym80'],
  ['hoist', 'Hoist'],
  ['cybex', 'Cybex'],
  ['egym', 'eGym'],
  ['panatta', 'Panatta'],
  ['nautilus', 'Nautilus'],
  ['milon', 'milon'],
  ['star-trac', 'Star Trac'],
  ['concept2', 'Concept2'],
  ['generic', 'Sonstige / unbekannt'],
];
export const CATALOG_MANUFACTURERS: Manufacturer[] = MANUFACTURERS.map(([id, name]) => ({ id, name, updatedAt: T0 }));

/** Produktlinien → welche Standard-Geräte (Übungs-IDs) sie typischerweise enthalten. */
type Line = { mf: string; line: string; kind: EquipmentKind; step: number; exercises: string[] };

const SELECTORIZED_FULL = [
  'chest-press',
  'incline-chest-press',
  'butterfly',
  'reverse-fly',
  'shoulder-press',
  'lateral-raise-machine',
  'lat-pulldown',
  'seated-row',
  'pullover',
  'biceps-curl-machine',
  'triceps-press',
  'leg-press',
  'leg-extension',
  'leg-curl-seated',
  'leg-curl-lying',
  'abductor',
  'adductor',
  'glute-machine',
  'calf-raise',
  'back-extension',
  'ab-crunch',
  'rotary-torso',
  'assisted-pullup',
];
const SELECTORIZED_CORE = [
  'chest-press',
  'butterfly',
  'reverse-fly',
  'shoulder-press',
  'lat-pulldown',
  'seated-row',
  'biceps-curl-machine',
  'triceps-press',
  'leg-press',
  'leg-extension',
  'leg-curl-seated',
  'abductor',
  'adductor',
  'back-extension',
  'ab-crunch',
];
const PLATE_LOADED = ['chest-press', 'incline-chest-press', 'shoulder-press', 'lat-pulldown', 'seated-row', 't-bar-row', 'leg-press', 'hack-squat', 'hip-thrust', 'calf-raise'];

/** Noch nicht geprüfte Linien (generiert aus typischen Gerätetypen) – werden nach und nach durch Herstellerdaten ersetzt. */
const LINES: Line[] = [
  { mf: 'technogym', line: 'Selection 700', kind: 'selectorized', step: 2.5, exercises: SELECTORIZED_FULL },
  { mf: 'technogym', line: 'Selection 900', kind: 'selectorized', step: 2.5, exercises: SELECTORIZED_CORE },
  { mf: 'technogym', line: 'Pure Strength', kind: 'plate_loaded', step: 2.5, exercises: PLATE_LOADED },
  { mf: 'precor', line: 'Discovery', kind: 'selectorized', step: 2.5, exercises: SELECTORIZED_FULL },
  { mf: 'precor', line: 'Resolute', kind: 'selectorized', step: 2.5, exercises: SELECTORIZED_CORE },
  { mf: 'gym80', line: 'Sygnum', kind: 'selectorized', step: 2.5, exercises: SELECTORIZED_FULL },
  { mf: 'gym80', line: 'Pure Kraft', kind: 'plate_loaded', step: 2.5, exercises: PLATE_LOADED },
  { mf: 'cybex', line: 'Eagle NX', kind: 'selectorized', step: 2.5, exercises: SELECTORIZED_FULL },
  { mf: 'cybex', line: 'Prestige', kind: 'selectorized', step: 2.5, exercises: SELECTORIZED_CORE },
  { mf: 'egym', line: 'Smart Strength', kind: 'selectorized', step: 1, exercises: SELECTORIZED_CORE },
  { mf: 'panatta', line: 'Fit Evo', kind: 'selectorized', step: 2.5, exercises: SELECTORIZED_FULL },
  { mf: 'panatta', line: 'Monolith', kind: 'selectorized', step: 2.5, exercises: SELECTORIZED_CORE },
  { mf: 'panatta', line: 'Freeweight HP', kind: 'plate_loaded', step: 2.5, exercises: PLATE_LOADED },
  { mf: 'nautilus', line: 'Inspiration', kind: 'selectorized', step: 2.5, exercises: SELECTORIZED_CORE },
  { mf: 'nautilus', line: 'Impact', kind: 'selectorized', step: 2.5, exercises: SELECTORIZED_CORE },
  { mf: 'milon', line: 'Kraftzirkel', kind: 'selectorized', step: 1, exercises: SELECTORIZED_CORE },
];

const exName = new Map(EXERCISES.map(([id, name]) => [id, name]));

const slug = (x: string) =>
  x
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const GENERIC_MODELS: EquipmentModel[] = LINES.flatMap((l) =>
  l.exercises.map((ex) => ({
    id: `${l.mf}--${slug(l.line)}--${ex}`,
    manufacturerId: l.mf,
    line: l.line,
    name: exName.get(ex) ?? ex,
    kind: l.kind,
    exerciseId: ex,
    weightStepKg: l.step,
    updatedAt: T0,
  })),
);

const seen = new Set<string>();
/** Geprüfte Modelle von den Herstellerseiten (siehe verifiedModels.ts) */
export const VERIFIED_CATALOG_MODELS: EquipmentModel[] = VERIFIED_MODELS.flatMap(([mf, line, name, model, src]) => {
  const exerciseId = exerciseForProduct(name);
  const id = `${mf}--${slug(model || `${line}-${name}`)}`;
  if (!exerciseId || seen.has(id)) return [];
  seen.add(id);
  return [
    {
      id,
      manufacturerId: mf,
      line,
      name,
      modelNumber: model || undefined,
      sourceUrl: src,
      verified: true,
      kind: kindForLine(line),
      exerciseId,
      weightStepKg: 2.5,
      updatedAt: T0,
    },
  ];
});

export const CATALOG_MODELS: EquipmentModel[] = [...VERIFIED_CATALOG_MODELS, ...GENERIC_MODELS];

/**
 * Frühere, generierte Modell-IDs (Katalog v1) der inzwischen geprüften Hersteller → neues Modell
 * (gleicher Hersteller, passende Linie, gleiche Übung) oder null, wenn es keine Entsprechung gibt.
 */
const OLD_LINES: [mf: string, oldLine: string, newLine: RegExp, exercises: string[]][] = [
  ['matrix', 'Ultra', /^Ultra$/, SELECTORIZED_FULL],
  ['matrix', 'Versa', /^Versa$/, SELECTORIZED_CORE],
  ['matrix', 'Aura', /^Aura$/, SELECTORIZED_CORE],
  ['matrix', 'Magnum (Plate Loaded)', /^Magnum/, PLATE_LOADED],
  ['life-fitness', 'Insignia', /^Insignia/, SELECTORIZED_FULL],
  ['life-fitness', 'Optima', /^Axiom/, SELECTORIZED_CORE],
  ['hammer-strength', 'Plate-Loaded', /^Plate-Loaded$/, PLATE_LOADED],
  ['hammer-strength', 'Select', /^Select$/, SELECTORIZED_CORE],
  ['hoist', 'ROC-IT', /^ROC-IT Selectorized$/, SELECTORIZED_FULL],
  ['hoist', 'HD Dual', /^HD Dual$/, SELECTORIZED_CORE],
];
export const LEGACY_MODEL_ALIAS: Record<string, string | null> = Object.fromEntries(
  OLD_LINES.flatMap(([mf, oldLine, newLine, exercises]) =>
    exercises.map((ex) => [
      `${mf}--${slug(oldLine)}--${ex}`,
      VERIFIED_CATALOG_MODELS.find((m) => m.manufacturerId === mf && newLine.test(m.line ?? '') && m.exerciseId === ex)?.id ?? null,
    ]),
  ),
);

/** Anzeigename eines Modells: „Chest Press · Hoist ROC-IT Selectorized“ (Gerät vorne, Linie hinten, ohne Modellnummer) */
export function modelTitle(m: Pick<EquipmentModel, 'line' | 'name'>, mf?: Pick<Manufacturer, 'name'>): string {
  return `${m.name} · ${[mf?.name, shortLine(m.line)].filter(Boolean).join(' ')}`;
}

/** Bekannte Gerätehersteller je Katalog-Gym (vor Ort geprüft); weitere ergänzen Nutzer auf der Gym-Seite */
const GYM_BRANDS: Record<string, string[]> = {
  'iron-soul-kln': ['matrix', 'hoist'],
};

/** Katalog-Gyms (aktuell: Köln, Urban-Sports-Club-Partner) */
export const CATALOG_GYMS: Gym[] = USC_KOELN_GYMS.map(([slug, name, kind, chain, district, street, plans]) => ({
  brands: GYM_BRANDS[slug],
  id: `usc-koeln-${slug}`,
  name,
  kind,
  chain: chain ?? undefined,
  district,
  address: street,
  city: 'Köln',
  uscPlans: plans,
  sourceUrl: `https://urbansportsclub.com/de/venues/${slug}`,
  updatedAt: T0,
}));

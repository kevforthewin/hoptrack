# HopTrack – Hinweise für Claude

Gym-Tracker (PWA + Capacitor-Hülle) für Leute, die in mehreren Studios trainieren. Slogan: „Dein Gym-Tracker für mehr als ein Studio“.
Live: https://kevforthewin.github.io/hoptrack/ · Repo: kevforthewin/hoptrack · Arbeitsbranch: claude/gym-progress-tracker-c5zgr2, fertige Arbeit darf nach main: dauerhafte Freigabe des Nutzers, ohne Rückfrage pushen (vorher Tests und Build grün).

## Zusammenarbeit
- Antworten an den Nutzer auf Deutsch, ehrlich, kurz. App schlank halten.
- Jede Änderung ein eigener, zurücknehmbarer Commit. Nach Push auf main deployt GitHub Pages automatisch.
- Bewusst NICHT einbauen: KI-Coach/Chatbot, Excel-Export, Druck-Gamification. (Pausen-Timer gibt es seit Dez. 2026 auf Wunsch, abschaltbar.)
- Einfachheit vor Funktionen (Nutzerwunsch Dez. 2026, Ziel: erfolgreichster Fitness-Tracker Deutschlands): Kern = „Gym öffnen, nächste Übung sehen, Satz mit einem Tipp bestätigen“. Neues nur, wenn es dem Kern dient; Fortgeschrittenes eingeklappt. Keine generischen Tipp-Hinweise. Pro Aktion genau ein Weg. Im Plan nur feste Übungen (Bewegungsplätze abgeschafft, Ersatz pro Gym über `insteadIn`).
- Vor jedem Push: `npm test`, `npm run e2e` (Playwright, echte Abläufe im lokalen Modus), Build. Neue Abläufe bekommen einen e2e-Test in `e2e/`.
- Keine privaten Daten des Nutzers in Code/Commits (Adresse, private E-Mail). Impressum-Daten erst eintragen, wenn der Nutzer c/o-Adresse + App-E-Mail liefert (`src/legal/operator.ts`).
- Einheitliches Design (Nutzerwunsch): Neues sieht aus wie Bestehendes gleicher Art – gleiche Komponente statt Eigenbau. Auswahl auf Hauptseiten = `PickerBox` (ui.tsx, Kasten wie „Wo trainierst du heute?“), Formular-Auswahl = `select.input`, Sheets = `Modal`, Bestätigen = `askConfirm`, Hinweis-Chips = `chip`. Vollbild-Ebenen per Portal an body (sonst liegen sie unter der Navigation).
- Farben (Nutzerwunsch, Dez. 2026): genau ein Orange (`goal`, palette.ts) für den wichtigsten Knopf je Bildschirm, „Nächstes Training“, trainierte Tage und Geschafftes – nie für etwas Schlechtes. Alles andere Weiß/Grau (auch Auswahl, „schwächer“, Superset, Hinweise). Gelb (`best`) nur PRs, Violett (`cardio`) nur Cardio, Rot nur Löschen/Fehler, kein Grün. Muskeln (alle Figuren, 3D, Chips): je kräftiger das Orange, desto mehr gearbeitet – Übung: Zielmuskel kräftig, Synergist hell; Training: nach gezählten Sets (Synergist ½); Fortschritt/Weekly Volume: Orange = genug, Blau (`LOW`) = zu wenig. Blau nirgends sonst (`muscleMap.ts`). `palette.test.ts` prüft das.
- Kein Code aus „Stacked“. Nie nach Supabase service_role/secret key fragen.

## Prüfen
```
npx prettier --single-quote --print-width 180 --write <dateien>
npx tsc -b && npx vitest run && npm run build
```
- i18n: Texte über `tr('Deutscher Text')`, Englisch in `src/i18n/en.ts`. Fehlende Schlüssel: `EXTRACT=1 npx vitest run src/i18n` → `scripts/i18n-missing.json` (nicht committen), ergänzen mit `node scripts/i18n-add.cjs <json>`.
- Katalog: `src/catalog/catalog.ts`, danach `CATALOG_VERSION` in `src/local/db.ts` erhöhen, `npm run catalog:sql`, neue Migration in `supabase/migrations/` + an `supabase/setup_all.sql` anhängen. Der Nutzer führt das SQL im Supabase SQL Editor aus (geteilte Tabellen brauchen die Zeilen, sonst sind Geräte für andere unsichtbar).
- Neue lokale Felder brauchen DB-Spalten (Sync mappt camelCase ↔ snake_case).
- Übungen ohne 3D: `NO_ANIMATION_YET` in `src/domain/exerciseLibrary.ts`.
- Regeln für 3D-Animationen (aus der Übungs-Durchsicht): `docs/animation-regeln.md` – vor Änderungen an Übungen lesen und neue Regeln dort ergänzen.
- 3D-Figur ist auf 90 % Muskelmasse verschlankt (`SLIM = 0.9` in `src/three/galan.ts`, Muskeln rücken zur Knochenachse; Kopf/Hände/Füße nicht). Mögliche Fehlerquelle bei Darstellungsproblemen: Lücken zu Polstern/Bank, Griffe, Übergänge Hand/Fuß. Vergleich mit Originalmasse: Dev3D `?slim=1`.
- Trainingsansicht (Dez. 2026): immer genau eine aktuelle Übung (`ExerciseCard` + `SetBoard`), darunter „Danach“ als Zeilen, fertige und ausgeblendete im Sheet „Alle Übungen“. Gewicht und Reps sind zwei gleiche Leisten: grau unterlegt = aktueller Wert (antippen = eintippen), daneben ändern (Gewicht −/+ mit Schrittweite, Reps als Zahlen in `RepsDial`). **Gespeichert wird nur mit dem orangen Knopf**, danach „Rückgängig“; Kachel antippen = ändern. Pause klein im Kopf (`RestTimer`), Länge und Überspringen im Fenster dahinter. Beim Speichern darf nichts springen, und **Gewicht/Reps liegen bei jeder Übung auf derselben Höhe**: Der Kopf ist fest 84 px hoch, zwischen Kopf und Set-Kacheln kommt nichts dazu – Hinweis, Scheibenrechner, Notiz stehen unter dem Knopf. Übungen nach Zeit/Strecke: `SetTable`.
- Fortschritt (Dez. 2026): **keine Prozente und kein Gesamtwert über Übungen** (Nutzer: „totaler Bullshit“) – oben drei gezählte Antworten (`OverviewTab`), sonst echte Sets mit der Veränderung darunter („52,5 kg × 9“ / „+7,5 kg“, bei Stagnation „seit 3 Trainings“). Wording: „Progress“ / „Stagnation“, jede Überschrift für sich verständlich und konkret („Diese Woche noch 2 Trainings“, „4 Muskeln zu wenig trainiert“), keine Erklärzeilen in der Kachel – Details stehen hinter dem ⓘ. Eine Quelle für alle Ansichten: `src/domain/lifts.ts` (gesteigert / hängt ab 3 Trainings / schwächer erst nach zwei schwachen Trainings; je Gerät, Machine Matching zusammen, ohne Deload und Unterwegs) und `src/domain/weeks.ts`. „Nächstes Ziel“ steht nur in der Übung selbst und kommt aus `targetFor`, also dasselbe Ziel wie auf der Übungskarte. Mit Gym-Filter keine Bewertung von Wochenziel und Muskeln. Bewusst nicht: Gesamtgewicht, Kraft-Score, Serien, Kalorien, Erholung, Pins.
- Muskelbilder im Training: stehende Figur, Zielmuskel leuchtet entlang der Fasern (`src/domain/muscleShot.ts`, `public/muskeln/`). Neu rendern: `scripts/render-muskeln.cjs` + `scripts/pack-muskeln.py`, Ansicht und Faserverlauf in `src/dev/DevMuskeln.tsx`. Keine aufgesetzten Pfeile.
- **Steigerung** (`src/domain/progression.ts`): alle Sets am oberen Ende der Rep-Range → mehr Gewicht; wie viel, sagen die geschafften Reps (eine Stufe immer, mehr nur bis +10 % und wenn die Reps dort reichen; angelehnt an ACSM 2009 und APRE). Nach 3 Trainings ohne Steigerung einmal leichter, dann jedes Training eine Stufe zurück. Gegengewicht (unterstützte Klimmzüge): weniger Hilfe = Steigerung.
- **Lange Pause** (ab 4 Wochen ohne diese Übung, egal in welchem Gym): 10 % leichter, ab 8 Wochen 20 % – derselbe Ablauf wie am neuen Gerät („6 Wochen Pause: Wie viele Reps schaffst du?“). Kraft noch da → im nächsten Set direkt altes Gewicht, nie darüber; sonst jedes Training eine Stufe zurück.
- **Gewichte sind immer einstellbar** (`src/domain/loadStep.ts`): Vorschlag und −/+ nutzen dieselbe Stufe. Feinere Stufen lernt die App aus benutzten Gewichten; 5-kg-Geräte erkennt sie an der Korrektur („Geht hier nur in 5-kg-Stufen? Ja“). Nächste Stufe über 17 % schwerer → erst mehr Reps („Erst 16 Reps, dann 12,5 kg“), höchstens 4 über der Rep-Range.
- **Progress geht mit ins andere Gym** (`src/domain/strength.ts`): Leistung = gemeinsame Kraft × Faktor je Gerät, gelernt aus allen Trainings der Übung (Kalman-Filter). Zurück nach mindestens 2 Trainings woanders wird der Zuwachs mitgenommen (höchstens 10 %, nie nach unten), Grund unter dem Knopf („+2,5 kg dank Progress in Gym 2“). Neues Gerät: erstes Set als Test („So viele saubere Reps, wie du schaffst“), danach passt HopTrack das Gewicht an. Keine Übertragung auf andere Übungen, bei Gegengewicht oder unterwegs. Die Zahlen darin sind Annahmen, keine Studienwerte. Für User ein Satz: „Wirst du in einem Gym stärker, zählt das auch im anderen.“ Nicht als „wissenschaftlich bewiesen“ bewerben.
- **„Machine Matching“** = baugleiche Geräte in zwei Gyms freiwillig verbinden, dann gelten dieselben Kilo (Badge „Matched · <Gym>“). Nur im Menü der Übung und am Gerät auf der Gym-Seite (`MatchField`) – keine Abfrage beim Training.
- UI bleibt Deutsch, aber Fachbegriffe wie in der Community (Englisch): Sets, Reps, Rep-Range, PR, Warm-up, Rest Timer, Superset, Drop-Set, Weekly Volume, Full Body, Upper/Lower, Push/Pull/Legs, Compound/Isolation, Free Weights, Working Sets.

## Native Apps
- Capacitor 8.3.5, `npm run build:native`, App-ID vorläufig `de.hoptrack.app` (vor Apple-Registrierung mit Nutzer bestätigen).
- CI `.github/workflows/native.yml`: iOS-Simulator-Build (macos-15-intel, arm64-Macs oft ausgelastet) + Android-Debug-APK.

## Stand / offen (Dez. 2026)
- Nutzer: GitHub Pro + Repo privat; c/o-Adresse + App-E-Mail; Apple-Developer-Konto; später Gewerbe; Supabase-AVV.
- Danach: Impressum/Datenschutz, Signieren + TestFlight-Upload, Premium-Stufe (Ziel: Urban-Sports-Club-App-Katalog) – Konzept vorher abstimmen.
- Test durch einen Freund ist verschoben (noch nicht gestartet). Sobald er läuft: Feedback sammeln, keine großen Umbauten währenddessen.
- E-Mail: Supabase „Confirm email“ ist AUS (Dez. 2026) – eingebauter Supabase-Mailversand erreicht nur Team-Mitglieder, Vorlagen erst mit eigenem SMTP änderbar. Damit geht auch „Passwort vergessen“ für Tester nicht.
  Sobald die App-E-Mail steht: SMTP (z. B. Resend/Brevo) in Supabase eintragen, „Confirm email“ wieder an, Vorlage „Confirm signup“ mit Code `{{ .Token }}` statt Link (App hat die Code-Eingabe schon: `AuthForm`, `verifySignupCode`).
- Ideen später: 3D für Übungen in NO_ANIMATION_YET, Körperfigur-Varianten; Gyms deutschlandweit (z. B. OpenStreetMap, Lizenz/Quellenangabe vorher klären), online in Supabase durchsuchbar statt im Bundle.

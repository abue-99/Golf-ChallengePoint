/**
 * Starter library of lessons along the DGV framework (RTK): one complete
 * session with all five training types plus focused lessons for putting,
 * short game, long game, course play, athletics and mental skills.
 * Texts are our own wording; numbers are typical goals coaches adapt.
 * Each lesson is copied once per coach (key = templateKey).
 */
import type { LessonSection, LessonVariant } from './rtk-rules';
import type { TrainingType } from './rtk-catalog';

export type StarterLesson = {
  key: string;
  name: string;
  description: string;
  focusArea:
    | 'SETUP'
    | 'PUTTING'
    | 'SHORT_GAME'
    | 'LONG_GAME'
    | 'TACTICAL'
    | 'FITNESS'
    | 'MENTAL';
  subCapability: string | null;
  subSubCapability?: string | null;
  location:
    | 'DRIVING_RANGE'
    | 'SHORT_GAME_AREA'
    | 'PUTTING_GREEN'
    | 'INDOOR_BAY'
    | 'ON_COURSE';
  trainingType: TrainingType;
  trainingObjective: string;
  successCriteria: string;
  targetScore?: number;
  targetAttempts?: number;
  sections: LessonSection[];
  variants: LessonVariant[];
  moduleTags: string[];
  pressureTags: string[];
};

const s = (
  id: string,
  type: TrainingType,
  minutes: number,
  title: string,
  goal: string,
  content: string,
): LessonSection => ({ id, type, minutes, title, goal, content });

const easier = (text: string): LessonVariant => ({ level: 'easier', text });
const harder = (text: string): LessonVariant => ({ level: 'harder', text });

export const STARTER_LESSONS: StarterLesson[] = [
  // ─── Complete session (all five training types) ──────────────────────────
  {
    key: 'rtk-session-mid-irons',
    name: 'Komplette Einheit: Mittlere Eisen (VT → WT)',
    description:
      'Eine 2-Stunden-Einheit, die alle fünf Trainingsarten nacheinander durchläuft: vom Aufwärmen über Technik und Streuung bis zum Wettkampfspiel mit Punkten.',
    focusArea: 'LONG_GAME',
    subCapability: 'midIrons',
    location: 'DRIVING_RANGE',
    trainingType: 'SAT',
    trainingObjective:
      'Mittlere Eisen (7er–8er) mit stabiler Richtung und Länge in wettkampfnahe Situationen übertragen.',
    successCriteria:
      'Im Wettkampfteil mindestens 7 von 10 Bällen im Zielkorridor (Breite ca. 15 m) bei wechselnden Zielen.',
    targetScore: 7,
    targetAttempts: 10,
    sections: [
      s(
        'vt',
        'VT',
        20,
        'Vorbereiten',
        'Körper und Kopf auf die Einheit einstellen.',
        'Kurzes Mobilisationsprogramm (Hüfte, Brustwirbelsäule, Schultern), danach 10 halbe Schwünge mit Wedge und 10 Dreiviertel-Schwünge mit dem 8er-Eisen. Ziel und Schwerpunkt der Einheit festlegen und kurz notieren.',
      ),
      s(
        'ftt',
        'FTT',
        25,
        'Technik aufbauen',
        'Eine Technikbaustelle gezielt bearbeiten (z. B. Treffmoment).',
        'Nur ein Schwerpunkt: z. B. Ball-dann-Boden-Kontakt. Hilfsmittel: Handtuch 10 cm hinter dem Ball oder Spray-Linie. Langsame Schwünge, Zwischenpositionen halten, nach jedem Ball Rückmeldung (Divot, Kontaktgefühl) notieren. 25–30 Bälle, viel Pause zwischen den Schlägen.',
      ),
      s(
        'stt',
        'STT',
        25,
        'Technik stabilisieren',
        'Die neue Bewegung bei voller Geschwindigkeit wiederholbar machen.',
        'Volle Schwünge auf ein festes Ziel. Je 5 Bälle als Block, nach jedem Block Ergebnis bewerten (Kontakt 1–3, Richtung 1–3). Ab dem 3. Block Schläger zwischen 7er und 8er wechseln.',
      ),
      s(
        'sat',
        'SAT',
        25,
        'Situationen anpassen',
        'Unterschiedliche Aufgaben ohne Wiederholung lösen.',
        'Jeder Ball ist anders: Ziel wechseln, Länge wechseln (Stock-, ¾-Schlag), hohe und flache Flugbahn, leichte Hang- oder Rough-Lage simulieren. Vor jedem Ball die komplette Pre-Shot-Routine.',
      ),
      s(
        'wt',
        'WT',
        20,
        'Wettkampf',
        'Ergebnis unter Druck abrufen.',
        '10 Bälle, jeder mit Routine auf wechselnde Ziele, Zielkorridor ca. 15 m breit. Ergebnis notieren und mit dem letzten Mal vergleichen. Optional gegen Trainingspartner im Lochspielmodus.',
      ),
    ],
    variants: [
      easier(
        'Zielkorridor auf 25 m verbreitern und im Wettkampfteil 15 Bälle zulassen.',
      ),
      easier('Mit dem 9er-Eisen statt mit 7er/8er beginnen.'),
      harder(
        'Zielkorridor auf 10 m verkleinern; ein Fehlschlag kostet 2 Punkte.',
      ),
      harder(
        'Wettkampfteil mit Zeitlimit: 30 Sekunden pro Schlag inklusive Routine.',
      ),
    ],
    moduleTags: [
      'target-strategy',
      'club-choice',
      'pre-shot-routine',
      'strike',
      'evaluate',
    ],
    pressureTags: [
      'precision',
      'variability',
      'situationVariability',
      'mental',
    ],
  },
  {
    key: 'rtk-course-session',
    name: 'Platz-Einheit: 9 Loch mit Aufgaben',
    description:
      'Training auf dem Platz mit klaren Aufgaben pro Loch, damit das Gelernte vom Übungsgelände auf die Runde übertragen wird.',
    focusArea: 'TACTICAL',
    subCapability: 'courseManagement',
    location: 'ON_COURSE',
    trainingType: 'SAT',
    trainingObjective:
      'Spielstrategie pro Loch planen, umsetzen und nach der Runde auswerten.',
    successCriteria:
      'Für alle 9 Löcher einen Plan notiert und mindestens 6 Pläne umgesetzt.',
    targetScore: 6,
    targetAttempts: 9,
    sections: [
      s(
        'plan',
        'VT',
        15,
        'Game Plan',
        'Vor der Runde für jedes Loch eine Strategie festlegen.',
        'Für jedes Loch notieren: Zielbereich vom Abschlag, sicherer Fehler-Bereich, Schlägerwahl, gewünschte Position für den Schlag aufs Grün.',
      ),
      s(
        'play',
        'SAT',
        90,
        '9 Loch spielen',
        'Den Plan umsetzen, auch wenn ein Schlag misslingt.',
        'Auf jedem Loch eine Zusatzaufgabe: z. B. Loch 1–3 nur zur Grünmitte spielen, Loch 4–6 jeden Putt von außerhalb 2 m lagen, Loch 7–9 jede Annäherung aus dem Rough mit Ziel „sicher aufs Grün“. Ergebnis und Plan-Umsetzung je Loch notieren.',
      ),
      s(
        'review',
        'WT',
        15,
        'Auswertung',
        'Muster erkennen.',
        'Welche Pläne gingen auf? Wo kosteten Entscheidungen Schläge? Zwei Erkenntnisse für das nächste Training festhalten und in der App mit dem Coach teilen.',
      ),
    ],
    variants: [
      easier('Nur 6 Löcher und nur eine Zusatzaufgabe für alle Löcher.'),
      harder(
        'Zählspiel mit Score-Ziel und zwei Bällen: der schlechtere zählt.',
      ),
    ],
    moduleTags: ['target-strategy', 'club-choice', 'risk-reward', 'evaluate'],
    pressureTags: ['situationVariability', 'situationComplexity', 'mental'],
  },

  // ─── Putting ───────────────────────────────────────────────────────────
  {
    key: 'rtk-putt-start-line',
    name: 'Putten: Startlinie (Tor-Übung)',
    description:
      'Der Ball startet genau auf der gewollten Linie – Grundlage für alle kurzen Putts.',
    focusArea: 'PUTTING',
    subCapability: 'shortPutting',
    subSubCapability: 'startLineAccuracy',
    location: 'PUTTING_GREEN',
    trainingType: 'FTT',
    trainingObjective:
      'Schlägerblatt im Treffmoment square, Ball startet auf Linie.',
    successCriteria:
      '18 von 20 Putts rollen durch das Tor, ohne es zu berühren.',
    targetScore: 18,
    targetAttempts: 20,
    sections: [
      s(
        'setup',
        'VT',
        5,
        'Aufbau',
        'Tor bauen und Ausrichtung prüfen.',
        'Zwei Tees 30 cm vor dem Ball, Abstand knapp größer als der Ball. Gerader Putt von 1,5 m. Ausrichtung mit Linie auf dem Ball oder Alignment-Stick prüfen.',
      ),
      s(
        'drill',
        'FTT',
        15,
        'Tor-Putts',
        'Ball rollt sauber durch das Tor.',
        '20 Putts durch das Tor, nach jedem Putt kurz beurteilen: Blatt offen, geschlossen oder square? Treffer zählen.',
      ),
      s(
        'check',
        'STT',
        10,
        'Mit Ziel',
        'Startlinie mit echtem Loch verbinden.',
        'Tor bleibt, dahinter liegt das Loch (1,5–2 m). 10 Putts: zählt nur, wenn Tor und Loch getroffen.',
      ),
    ],
    variants: [
      easier('Tor breiter stellen (zwei Ballbreiten).'),
      harder(
        'Tor auf Ballbreite plus 5 mm verengen und Abstand auf 3 m erhöhen.',
      ),
    ],
    moduleTags: ['alignment', 'face-control', 'tempo-rhythm'],
    pressureTags: ['precision'],
  },
  {
    key: 'rtk-putt-speed',
    name: 'Putten: Tempo und Lag (Leiter 5–15 m)',
    description:
      'Lange Putts nahe ans Loch bringen und so Drei-Putts vermeiden.',
    focusArea: 'PUTTING',
    subCapability: 'longPutting',
    subSubCapability: 'lagPutting',
    location: 'PUTTING_GREEN',
    trainingType: 'STT',
    trainingObjective:
      'Längenkontrolle aus 5–15 m, Ball stoppt in einer 1-m-Zone.',
    successCriteria: '8 von 12 Putts stoppen im Zielkreis mit 1 m Radius.',
    targetScore: 8,
    targetAttempts: 12,
    sections: [
      s(
        'feel',
        'VT',
        5,
        'Grüngeschwindigkeit fühlen',
        'Die Geschwindigkeit des Tages kennenlernen.',
        'Je 2 Putts auf 5, 10 und 15 m ohne Loch – nur Gefühl, auf die Ausrollstrecke achten.',
      ),
      s(
        'ladder',
        'STT',
        15,
        'Leiter',
        'Längen der Reihe nach treffen.',
        'Ziele bei 5, 8, 11 und 14 m. Je drei Durchgänge der Reihe nach. Ball muss jeweils hinter dem vorigen und vor dem nächsten Ziel liegen bleiben.',
      ),
      s(
        'random',
        'SAT',
        10,
        'Zufallslängen',
        'Jede Länge nur einmal spielen.',
        '12 Putts, jedes Mal neue Länge und Richtung (bergauf, bergab, seitlich). Treffer im 1-m-Kreis zählen.',
      ),
    ],
    variants: [
      easier('Zielkreis 1,5 m Radius, nur bergauf putten.'),
      harder(
        'Zielkreis 60 cm, und jeder Putt, der 2 m zu kurz bleibt, kostet einen Punkt.',
      ),
    ],
    moduleTags: ['read-green', 'speed-control', 'swing-length', 'tempo-rhythm'],
    pressureTags: ['precision', 'variability'],
  },
  {
    key: 'rtk-putt-birdie-range',
    name: 'Putten: Birdie-Range 2–4 m',
    description:
      'Die entscheidenden mittellangen Putts – hier werden Birdies gemacht und Pars gerettet.',
    focusArea: 'PUTTING',
    subCapability: 'midPutting',
    location: 'PUTTING_GREEN',
    trainingType: 'WT',
    trainingObjective:
      'Mehr Putts zwischen 2 und 4 m lochen, auch unter Druck.',
    successCriteria: '7 von 10 Putts aus 2–4 m gelocht (Wettkampfrunde).',
    targetScore: 7,
    targetAttempts: 10,
    sections: [
      s(
        'read',
        'VT',
        5,
        'Lesen',
        'Breaks von zwei Seiten anschauen.',
        'Drei Löcher mit unterschiedlichem Break wählen. Vor jedem Putt von hinter dem Ball und von hinter dem Loch lesen, Ziel-Punkt festlegen.',
      ),
      s(
        'block',
        'STT',
        15,
        'Stationen',
        'Die eigene Routine bei jedem Putt durchziehen.',
        'Pro Loch 5 Putts aus 2, 3 und 4 m. Zwischen den Putts Ball neu ablegen und komplette Routine spielen.',
      ),
      s(
        'game',
        'WT',
        10,
        'Wettkampf 10 Putts',
        'Ergebnis unter Druck.',
        '10 Putts aus wechselnden Positionen (2–4 m) um verschiedene Löcher. Jeder Putt mit Routine, nur ein Versuch. Ergebnis eintragen und mit dem Testwert vergleichen.',
      ),
    ],
    variants: [
      easier('Abstand 1,5–3 m und nur gerade oder leicht brechende Putts.'),
      harder(
        'Serie: erst ab 3 gelochten Putts hintereinander zählt der Durchgang; bei Fehlputt zurück auf 0.',
      ),
    ],
    moduleTags: [
      'read-green',
      'pre-shot-routine',
      'speed-control',
      'focus-breathing',
    ],
    pressureTags: ['precision', 'mental', 'situationVariability'],
  },
  {
    key: 'rtk-green-reading',
    name: 'Putten: Grünlesen',
    description:
      'Neigung erkennen, Linie wählen und Geschwindigkeit dazu passen.',
    focusArea: 'PUTTING',
    subCapability: 'greenReading',
    location: 'PUTTING_GREEN',
    trainingType: 'SAT',
    trainingObjective:
      'Break richtig einschätzen und mit passender Geschwindigkeit spielen.',
    successCriteria:
      '6 von 10 Putts verpassen das Loch höchstens um 30 cm (oder fallen).',
    targetScore: 6,
    targetAttempts: 10,
    sections: [
      s(
        'feet',
        'FTT',
        10,
        'Neigung mit den Füßen',
        'Gefälle im Stand spüren.',
        'Auf der Linie zwischen Ball und Loch stehen und die Neigung mit den Füßen spüren; Schätzung in Prozent (1–4 %) ansagen.',
      ),
      s(
        'line',
        'SAT',
        15,
        'Linie und Tempo',
        'Gelesene Linie umsetzen.',
        'Vor jedem Putt Zielpunkt mit einem Tee markieren, dann putten. Danach prüfen: Linie oder Tempo falsch? 10 Putts mit wechselndem Break.',
      ),
      s(
        'reflect',
        'WT',
        5,
        'Auswertung',
        'Eigene Fehlertendenz kennen.',
        'Notieren, ob häufiger zu wenig oder zu viel Break gespielt wurde.',
      ),
    ],
    variants: [
      easier('Nur Putts mit einem Break in eine Richtung.'),
      harder(
        'Doppelbreaks und bergab; nur ein Blick von hinter dem Ball erlaubt.',
      ),
    ],
    moduleTags: ['read-green', 'visualise', 'speed-control'],
    pressureTags: ['situationVariability', 'situationComplexity'],
  },

  // ─── Short game ─────────────────────────────────────────────────────────
  {
    key: 'rtk-chip-landing',
    name: 'Chippen: Landezonen',
    description:
      'Landepunkt wählen und treffen – die Rollstrecke ergibt sich daraus.',
    focusArea: 'SHORT_GAME',
    subCapability: 'chipping',
    location: 'SHORT_GAME_AREA',
    trainingType: 'STT',
    trainingObjective: 'Bälle im vorher gewählten Landebereich landen lassen.',
    successCriteria: '12 von 20 Chips landen im Landebereich (Handtuch).',
    targetScore: 12,
    targetAttempts: 20,
    sections: [
      s(
        'basic',
        'FTT',
        10,
        'Grundtechnik',
        'Sauberer Kontakt mit kurzem Schwung.',
        'Ball rechts der Mitte, Gewicht links, Hände vor dem Ball. 15 Chips mit Fokus auf Kontakt.',
      ),
      s(
        'zones',
        'STT',
        15,
        'Handtuch-Ziel',
        'Landepunkt treffen.',
        'Handtuch 2 m auf dem Grün als Landezone. 20 Chips mit einem Schläger, Treffer zählen.',
      ),
      s(
        'clubs',
        'SAT',
        15,
        'Schlägerwahl',
        'Verhältnis Flug- zu Rollstrecke kennen.',
        'Dieselbe Landezone mit Sand Wedge, Pitching Wedge und 8er-Eisen. Notieren, wie weit der Ball jeweils rollt.',
      ),
    ],
    variants: [
      easier('Größere Landezone (zwei Handtücher) und flache Lage.'),
      harder('Landezone in 1 m Größe, wechselnde Lagen (Semi-Rough, Hang).'),
    ],
    moduleTags: ['read-lie', 'club-choice', 'low-point', 'strike'],
    pressureTags: ['precision', 'variability'],
  },
  {
    key: 'rtk-pitch-ladder',
    name: 'Pitchen: Wedge-Leiter 30–70 m',
    description: 'Längenkontrolle mit Wedges über Schwunglänge und Tempo.',
    focusArea: 'SHORT_GAME',
    subCapability: 'pitching',
    location: 'DRIVING_RANGE',
    trainingType: 'STT',
    trainingObjective: 'Längen zwischen 30 und 70 m auf 5 m genau spielen.',
    successCriteria: '6 von 10 Bällen landen höchstens 5 m vom Ziel.',
    targetScore: 6,
    targetAttempts: 10,
    sections: [
      s(
        'clock',
        'FTT',
        15,
        'Uhr-System',
        'Eigene Längen pro Schwunglänge kennen.',
        'Mit jedem Wedge Schwünge auf 8, 9 und 10 Uhr. Je 5 Bälle, durchschnittliche Länge notieren und eine persönliche Längentabelle anlegen.',
      ),
      s(
        'ladder',
        'STT',
        15,
        'Leiter',
        'Längen nacheinander treffen.',
        '30, 40, 50, 60, 70 m und zurück. Ziel: Ball landet im 5-m-Kreis.',
      ),
      s(
        'random',
        'WT',
        10,
        'Zufall',
        'Jede Länge nur einmal.',
        '10 Bälle, der Partner sagt die Länge an (30–70 m). Treffer zählen.',
      ),
    ],
    variants: [
      easier('Nur 40–60 m und 8-m-Kreis.'),
      harder('3-m-Kreis und Flughöhe zusätzlich vorgeben (hoch/flach).'),
    ],
    moduleTags: [
      'swing-length',
      'tempo-rhythm',
      'distance-wind',
      'club-choice',
    ],
    pressureTags: ['precision', 'variability'],
  },
  {
    key: 'rtk-up-down-9',
    name: 'Kurzes Spiel: Up & Down 9 Stationen',
    description:
      'Neun unterschiedliche Lagen rund ums Grün – jeweils einlochen in zwei Schlägen.',
    focusArea: 'SHORT_GAME',
    subCapability: 'upAndDown',
    subSubCapability: 'scrambling',
    location: 'SHORT_GAME_AREA',
    trainingType: 'WT',
    trainingObjective: 'Pars retten: Chip/Pitch/Bunker plus ein Putt.',
    successCriteria: '5 von 9 Stationen mit Up & Down.',
    targetScore: 5,
    targetAttempts: 9,
    sections: [
      s(
        'warm',
        'VT',
        5,
        'Einspielen',
        'Gefühl für Lagen und Grün bekommen.',
        'Je zwei Bälle Chip, Pitch und Bunker ohne Wertung.',
      ),
      s(
        'stations',
        'WT',
        30,
        '9 Stationen',
        'Jede Station mit nur einem Ball.',
        'Stationen z. B.: gute Lage kurz, gute Lage lang, Semi-Rough, tiefes Rough, Hang bergauf, Hang bergab, Grünbunker, kurze Fahne über Bunker, Fringe-Putt. Chip/Pitch und Putt mit voller Routine. Ergebnis je Station notieren.',
      ),
      s(
        'review',
        'SAT',
        5,
        'Auswertung',
        'Schwächste Lage finden.',
        'Station mit dem schlechtesten Ergebnis ist Schwerpunkt der nächsten Kurzspiel-Einheit.',
      ),
    ],
    variants: [
      easier('Zwei Versuche pro Station, der bessere zählt.'),
      harder('Gegen Partner: Lochspiel über die 9 Stationen.'),
    ],
    moduleTags: ['read-lie', 'club-choice', 'visualise', 'pre-shot-routine'],
    pressureTags: ['situationVariability', 'situationComplexity', 'mental'],
  },
  {
    key: 'rtk-bunker',
    name: 'Bunker: Grünbunker sicher aufs Grün',
    description: 'Sand statt Ball treffen und Länge über Schwunglänge steuern.',
    focusArea: 'SHORT_GAME',
    subCapability: 'bunkerPlay',
    subSubCapability: 'greensideBunker',
    location: 'SHORT_GAME_AREA',
    trainingType: 'FTT',
    trainingObjective: 'Jeder Ball verlässt den Bunker, Großteil im 3-m-Kreis.',
    successCriteria: '6 von 10 Bällen stoppen im 3-m-Kreis um die Fahne.',
    targetScore: 6,
    targetAttempts: 10,
    sections: [
      s(
        'line',
        'FTT',
        10,
        'Linie im Sand',
        'Eintrittspunkt kontrollieren.',
        'Linie in den Sand ziehen, ohne Ball schwingen und den Sand jeweils 3–5 cm vor der Linie treffen. 15 Wiederholungen.',
      ),
      s(
        'ball',
        'STT',
        15,
        'Mit Ball',
        'Ball aus dem Sand aufs Grün.',
        'Offenes Blatt, Stand leicht offen, Sand vor dem Ball treffen. 15 Bälle auf eine mittlere Fahne.',
      ),
      s(
        'target',
        'WT',
        10,
        'Zielwertung',
        'Ergebnis unter Wertung.',
        '10 Bälle auf wechselnde Fahnen, Treffer im 3-m-Kreis zählen.',
      ),
    ],
    variants: [
      easier('Flache Lage, große Grünfläche, 5-m-Kreis.'),
      harder('Spiegeleilage und kurze Fahne; Bälle aus Hanglagen im Bunker.'),
    ],
    moduleTags: ['read-lie', 'ball-position', 'low-point', 'face-control'],
    pressureTags: ['precision', 'variability'],
  },

  // ─── Long game ──────────────────────────────────────────────────────────
  {
    key: 'rtk-driver-corridor',
    name: 'Driver: Fairway-Korridor',
    description:
      'Mehr Fairways treffen durch eine klare Zielwahl und einen wiederholbaren Schwung.',
    focusArea: 'LONG_GAME',
    subCapability: 'driver',
    subSubCapability: 'driverAccuracy',
    location: 'DRIVING_RANGE',
    trainingType: 'SAT',
    trainingObjective:
      'Driver-Schläge sicher in einem Korridor von ca. 30 m Breite.',
    successCriteria:
      '10 von 14 Drives landen im Korridor (Fairway-Simulation).',
    targetScore: 10,
    targetAttempts: 14,
    sections: [
      s(
        'warm',
        'VT',
        10,
        'Aufwärmen',
        'Schwunggeschwindigkeit langsam steigern.',
        'Mit 7er-Eisen beginnen, über Holz 5 zum Driver: 50 %, 75 %, 90 % Tempo.',
      ),
      s(
        'shape',
        'STT',
        15,
        'Stammflugkurve',
        'Eigene Kurve (Draw/Fade) stabil spielen.',
        'Startlinie mit Alignment-Stick markieren. 15 Bälle mit Fokus auf gleiche Startrichtung und Kurve.',
      ),
      s(
        'holes',
        'WT',
        20,
        '14 Abschläge',
        'Wie auf der Runde: jeder Abschlag ein neues Loch.',
        'Für jeden Ball ein Fairway mit Zielen links und rechts festlegen (Flaggen, Bäume am Rand der Range). Routine, ein Ball, Treffer zählen.',
      ),
    ],
    variants: [
      easier('Korridor 40 m breit, auch Holz 3 erlaubt.'),
      harder(
        'Korridor 20 m und jede Hälfte der Bälle mit gewünschter Gegenkurve.',
      ),
    ],
    moduleTags: [
      'target-strategy',
      'alignment',
      'path',
      'face-control',
      'pre-shot-routine',
    ],
    pressureTags: ['precision', 'speed', 'mental'],
  },
  {
    key: 'rtk-shaping',
    name: 'Langes Spiel: Flugkurven formen',
    description: 'Draw, Fade, hoch und flach auf Ansage spielen.',
    focusArea: 'LONG_GAME',
    subCapability: 'shotShaping',
    location: 'DRIVING_RANGE',
    trainingType: 'SAT',
    trainingObjective: 'Flugkurve und Höhe bewusst wählen und spielen.',
    successCriteria: '6 von 9 angesagten Flugkurven gelingen.',
    targetScore: 6,
    targetAttempts: 9,
    sections: [
      s(
        'basics',
        'FTT',
        15,
        'Ursache und Wirkung',
        'Zusammenhang Schlägerblatt – Schwungbahn verstehen.',
        'Startrichtung über das Blatt, Kurve über Bahn relativ zum Blatt. Mit Alignment-Sticks je 5 Bälle Draw und Fade.',
      ),
      s(
        'nine',
        'SAT',
        20,
        'Neun Schläge',
        'Alle Kombinationen.',
        'Hoch/mittel/flach × Draw/gerade/Fade. Vor jedem Schlag ansagen, danach bewerten.',
      ),
    ],
    variants: [
      easier('Nur Draw und Fade auf mittlerer Höhe.'),
      harder('Zufällige Ansage durch Partner kurz vor dem Schlag.'),
    ],
    moduleTags: ['path', 'face-control', 'ball-position', 'visualise'],
    pressureTags: ['variability', 'complexity'],
  },
  {
    key: 'rtk-launch-monitor-test',
    name: 'Test: Launch-Monitor mittlere Eisen (10 Schläge)',
    description:
      'Wiederholbarer Referenztest mit Launch-Monitor, um Fortschritte bei Länge und Streuung zu messen.',
    focusArea: 'LONG_GAME',
    subCapability: 'ballStriking',
    location: 'INDOOR_BAY',
    trainingType: 'WT',
    trainingObjective:
      'Messbare Werte für Treffqualität, Länge und Streuung erfassen.',
    successCriteria: 'Test vollständig durchgeführt und Punkte eingetragen.',
    sections: [
      s(
        'warm',
        'VT',
        10,
        'Aufwärmen',
        'Gleiche Vorbereitung bei jedem Test.',
        'Immer dasselbe Aufwärmprogramm, 10 Bälle ohne Messung.',
      ),
      s(
        'test',
        'WT',
        15,
        '10 Schläge',
        'Messung unter gleichen Bedingungen.',
        '10 Schläge mit dem 7er-Eisen auf ein festes Ziel. Pro Schlag Punkte nach Abstand zum Ziel (z. B. <5 m 5 Punkte, <10 m 3 Punkte, <15 m 1 Punkt). Summe als Testergebnis eintragen; Carry und seitliche Abweichung zusätzlich notieren.',
      ),
    ],
    variants: [
      easier('Ziel näher (9er-Eisen).'),
      harder('Zusätzlich 10 Schläge mit dem 5er-Eisen.'),
    ],
    moduleTags: ['strike', 'face-impact', 'evaluate'],
    pressureTags: ['precision', 'mental'],
  },

  // ─── Tactics ────────────────────────────────────────────────────────────
  {
    key: 'rtk-course-management',
    name: 'Course Management: Risiko und Chance',
    description:
      'Entscheidungen auf dem Platz bewusst treffen: wann angreifen, wann sicher spielen.',
    focusArea: 'TACTICAL',
    subCapability: 'courseManagement',
    subSubCapability: 'riskAssessment',
    location: 'ON_COURSE',
    trainingType: 'SAT',
    trainingObjective:
      'Pro Schlag zwischen sicherer und aggressiver Option bewusst wählen.',
    successCriteria: 'Für alle Annäherungen die Wahl begründet und notiert.',
    sections: [
      s(
        'scout',
        'VT',
        10,
        'Löcher analysieren',
        'Gefahren und sichere Zonen kennen.',
        'Für 6 Löcher die Gefahren (Wasser, Aus, Bunker) und die breiteste Landezone eintragen.',
      ),
      s(
        'play',
        'SAT',
        60,
        'Zwei-Ball-Vergleich',
        'Optionen vergleichen.',
        'Auf jedem Loch zwei Bälle: einer mit sicherer, einer mit aggressiver Strategie. Ergebnis beider Bälle notieren.',
      ),
      s(
        'review',
        'WT',
        10,
        'Auswertung',
        'Eigene Strategie ableiten.',
        'Welche Strategie bringt auf welchen Löchern den besseren Score? Regeln für die nächste Turnierrunde festhalten.',
      ),
    ],
    variants: [
      easier('Nur 3 Löcher und nur die Abschläge vergleichen.'),
      harder(
        'Mit Score-Ziel und Wind-/Fahnenposition-Änderung durch den Coach.',
      ),
    ],
    moduleTags: ['target-strategy', 'risk-reward', 'club-choice', 'evaluate'],
    pressureTags: ['situationComplexity', 'mental'],
  },

  // ─── Athletics ──────────────────────────────────────────────────────────
  {
    key: 'rtk-warm-up',
    name: 'Athletik: Golf-Warm-up (10 Minuten)',
    description: 'Kurzes Programm vor jedem Training und jeder Runde.',
    focusArea: 'FITNESS',
    subCapability: 'mobility',
    location: 'DRIVING_RANGE',
    trainingType: 'VT',
    trainingObjective:
      'Körper in 10 Minuten auf schnelle Rotationen vorbereiten.',
    successCriteria: 'Programm vor jedem Training dieser Woche durchgeführt.',
    sections: [
      s(
        'pulse',
        'VT',
        3,
        'Puls hoch',
        'Körper erwärmen.',
        'Lockeres Laufen auf der Stelle, Hampelmann, Kniehebelauf – je 30 Sekunden.',
      ),
      s(
        'mob',
        'VT',
        4,
        'Mobilisation',
        'Gelenke öffnen.',
        'Hüftkreisen, Ausfallschritt mit Rotation, Arme kreisen, Brustwirbelsäule rotieren mit Schläger hinter den Schultern – je 8 Wiederholungen pro Seite.',
      ),
      s(
        'activate',
        'VT',
        3,
        'Aktivieren',
        'Schnelligkeit vorbereiten.',
        'Je 5 Schwünge mit dem umgedrehten Schläger (Griff unten), schneller werdend, beide Seiten.',
      ),
    ],
    variants: [
      easier('Nur Mobilisation, langsamer ausführen.'),
      harder('Zusätzlich 3 × 5 Medizinball-Rotationswürfe.'),
    ],
    moduleTags: ['balance-stance', 'rotation'],
    pressureTags: ['physical'],
  },
  {
    key: 'rtk-mobility',
    name: 'Athletik: Beweglichkeit für den Golfschwung',
    description:
      'Hüfte, Brustwirbelsäule und Schultern gezielt beweglicher machen.',
    focusArea: 'FITNESS',
    subCapability: 'mobility',
    subSubCapability: 'thoracicMobility',
    location: 'INDOOR_BAY',
    trainingType: 'FTT',
    trainingObjective:
      'Rotationsfähigkeit in Brustwirbelsäule und Hüfte verbessern.',
    successCriteria: '3 Einheiten pro Woche über 4 Wochen.',
    sections: [
      s(
        'thoracic',
        'FTT',
        10,
        'Brustwirbelsäule',
        'Mehr Rotation im Oberkörper.',
        'Vierfüßlerstand mit Hand am Kopf: Ellbogen zur Decke drehen, 2 × 10 je Seite. Offenes Buch in Seitenlage, 2 × 10 je Seite.',
      ),
      s(
        'hips',
        'FTT',
        10,
        'Hüfte',
        'Innen- und Außenrotation der Hüfte.',
        '90/90-Sitz mit Wechsel, 2 × 8. Tiefer Ausfallschritt mit Rotation, 2 × 6 je Seite.',
      ),
      s(
        'shoulders',
        'FTT',
        5,
        'Schultern',
        'Schulterblatt und Rotatoren.',
        'Wandengel 2 × 10, Theraband-Außenrotation 2 × 12.',
      ),
    ],
    variants: [
      easier('Bewegungsumfang kleiner, Pausen länger.'),
      harder('Endpositionen 5 Sekunden halten, zusätzliche Sätze.'),
    ],
    moduleTags: ['rotation', 'posture'],
    pressureTags: ['physical'],
  },
  {
    key: 'rtk-core',
    name: 'Athletik: Rumpfstabilität',
    description: 'Ein stabiler Rumpf überträgt Kraft und schützt den Rücken.',
    focusArea: 'FITNESS',
    subCapability: 'stability',
    subSubCapability: 'coreStability',
    location: 'INDOOR_BAY',
    trainingType: 'STT',
    trainingObjective: 'Stützkraft in Front- und Seitstütz steigern.',
    successCriteria:
      'Unterarmstütz 60 Sekunden und Seitstütz 45 Sekunden je Seite sauber halten.',
    sections: [
      s(
        'plank',
        'STT',
        8,
        'Stütze',
        'Rumpfspannung halten.',
        'Unterarmstütz 3 × 30–60 s, Seitstütz 3 × 20–45 s je Seite, 30 s Pause.',
      ),
      s(
        'anti',
        'STT',
        8,
        'Anti-Rotation',
        'Gegen Drehung stabil bleiben.',
        'Pallof Press mit Band 3 × 10 je Seite, Dead Bug 3 × 10.',
      ),
      s(
        'hips',
        'STT',
        6,
        'Hüftstrecker',
        'Gesäß kräftigen.',
        'Single Leg Bridge 3 × 10 je Seite.',
      ),
    ],
    variants: [
      easier('Stütz auf den Knien, kürzere Haltezeiten.'),
      harder('Instabile Unterlage oder Bein/Arm im Stütz anheben.'),
    ],
    moduleTags: ['balance-stance', 'posture'],
    pressureTags: ['physical'],
  },
  {
    key: 'rtk-power',
    name: 'Athletik: Sprung und Wurf (Schnellkraft)',
    description: 'Schnellkraft für mehr Schlägerkopfgeschwindigkeit.',
    focusArea: 'FITNESS',
    subCapability: 'power',
    subSubCapability: 'rotationalPower',
    location: 'INDOOR_BAY',
    trainingType: 'STT',
    trainingObjective: 'Explosive Bewegungen aus Beinen und Rumpf verbessern.',
    successCriteria:
      'Alle Sätze mit maximaler Geschwindigkeit und sauberer Landung.',
    sections: [
      s(
        'jumps',
        'STT',
        10,
        'Sprünge',
        'Kraft aus dem Boden.',
        'Standweitsprung 4 × 3, Strecksprung mit Armeinsatz 4 × 5. Volle Pause zwischen den Sätzen.',
      ),
      s(
        'throws',
        'STT',
        10,
        'Würfe',
        'Rotationskraft.',
        'Medizinball (2–3 kg) seitlich gegen die Wand 3 × 6 je Seite, Brustpass aus dem Sitz 3 × 6.',
      ),
      s(
        'speed',
        'SAT',
        5,
        'Speed-Schwünge',
        'Übertragung in den Schwung.',
        '10 Schwünge mit maximalem Tempo (leichter Schläger oder umgedreht), auf jede Seite.',
      ),
    ],
    variants: [
      easier('Leichterer Ball, kürzere Sprünge ohne Gegenbewegung.'),
      harder('Schwererer Ball und Sprünge über niedrige Hürden.'),
    ],
    moduleTags: ['rotation', 'weight-shift'],
    pressureTags: ['speed', 'physical'],
  },
  {
    key: 'rtk-endurance',
    name: 'Athletik: Grundlagenausdauer',
    description: 'Ausdauer für lange Runden und Turniertage.',
    focusArea: 'FITNESS',
    subCapability: 'endurance',
    location: 'INDOOR_BAY',
    trainingType: 'STT',
    trainingObjective: 'Grundlagenausdauer für 4–5 Stunden auf dem Platz.',
    successCriteria: 'Zweimal pro Woche 30–40 Minuten im lockeren Tempo.',
    sections: [
      s(
        'steady',
        'STT',
        35,
        'Lockerer Dauerlauf',
        'Im Gesprächstempo bleiben.',
        '30–40 Minuten Laufen, Radfahren oder Schwimmen in einem Tempo, bei dem man sich noch unterhalten kann.',
      ),
      s(
        'cool',
        'VT',
        5,
        'Auslaufen und Dehnen',
        'Erholung einleiten.',
        'Langsam auslaufen, Waden, Hüftbeuger und Brust je 30 Sekunden dehnen.',
      ),
    ],
    variants: [
      easier('20 Minuten, zügiges Gehen erlaubt.'),
      harder('Am Ende 4 × 1 Minute zügiger mit 1 Minute Trabpause.'),
    ],
    moduleTags: [],
    pressureTags: ['physical'],
  },

  // ─── Mental ─────────────────────────────────────────────────────────────
  {
    key: 'rtk-pre-shot-routine',
    name: 'Mental: Pre-Shot-Routine aufbauen',
    description:
      'Eine feste Abfolge vor jedem Schlag gibt Sicherheit und Fokus – im Training wie im Turnier.',
    focusArea: 'MENTAL',
    subCapability: 'routineCommitment',
    subSubCapability: 'preShotDiscipline',
    location: 'DRIVING_RANGE',
    trainingType: 'SAT',
    trainingObjective:
      'Eigene Routine festlegen und bei jedem Schlag gleich ablaufen lassen.',
    successCriteria:
      'Routine bei 9 von 10 Schlägen vollständig, Zeit pro Routine ±3 Sekunden gleich.',
    targetScore: 9,
    targetAttempts: 10,
    sections: [
      s(
        'design',
        'FTT',
        10,
        'Routine festlegen',
        'Eigene Schritte bestimmen.',
        'Drei Phasen festlegen: Denken (Lage, Ziel, Schläger), Fühlen (Probeschwung, Bild der Flugkurve), Ausführen (Ausrichten, ein Blick zum Ziel, schlagen). Schritte notieren.',
      ),
      s(
        'repeat',
        'STT',
        15,
        'Wiederholen',
        'Routine automatisieren.',
        '15 Bälle, jeder mit kompletter Routine. Partner stoppt die Zeit von Beginn bis Schlag.',
      ),
      s(
        'pressure',
        'WT',
        10,
        'Unter Wertung',
        'Routine auch unter Druck halten.',
        '10 Bälle mit Zielwertung. Partner prüft, ob die Routine vollständig war.',
      ),
    ],
    variants: [
      easier('Nur zwei Phasen (Ziel wählen, ausführen).'),
      harder(
        'Ablenkung durch Partner (Geräusche, Zeitdruck) während der Routine.',
      ),
    ],
    moduleTags: [
      'pre-shot-routine',
      'visualise',
      'focus-breathing',
      'post-shot-routine',
    ],
    pressureTags: ['mental'],
  },
  {
    key: 'rtk-reset',
    name: 'Mental: Reset nach Fehlern',
    description:
      'Einen schlechten Schlag abhaken und den nächsten wieder frei spielen.',
    focusArea: 'MENTAL',
    subCapability: 'emotionalControl',
    subSubCapability: 'responseAfterMistakes',
    location: 'ON_COURSE',
    trainingType: 'WT',
    trainingObjective:
      'Nach einem Fehlschlag in 3 Schritten zurück in den Fokus finden.',
    successCriteria:
      'Nach jedem Fehlschlag der Runde den Reset durchgeführt und notiert.',
    sections: [
      s(
        'plan',
        'VT',
        5,
        'Reset festlegen',
        'Eigenes Ritual bestimmen.',
        'Drei Schritte: 1. Ärger kurz zulassen (max. 10 Sekunden), 2. tief durchatmen und einen Anker setzen (z. B. Handschuh richten), 3. Blick auf den nächsten Schlag und dessen Ziel.',
      ),
      s(
        'play',
        'WT',
        60,
        '9 Loch mit Reset',
        'Ritual im Spiel anwenden.',
        'Auf der Runde nach jedem Schlag, der nicht wie geplant war, den Reset bewusst durchführen. Auf der Scorekarte markieren.',
      ),
      s(
        'review',
        'SAT',
        5,
        'Auswertung',
        'Wirkung erkennen.',
        'Wie war der Schlag nach dem Reset? Notieren, wann der Reset gut funktioniert hat und wann nicht.',
      ),
    ],
    variants: [
      easier(
        'Auf der Range üben: absichtlicher Fehlschlag, dann Reset und Zielschlag.',
      ),
      harder(
        'Turnierrunde: Partner bewertet nach der Runde, ob der Reset sichtbar war.',
      ),
    ],
    moduleTags: ['emotions', 'reset', 'focus-breathing', 'evaluate'],
    pressureTags: ['mental', 'situationComplexity'],
  },
];

export function starterMinutes(lesson: StarterLesson) {
  return lesson.sections.reduce((sum, section) => sum + section.minutes, 0);
}

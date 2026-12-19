/* Keep in sync with apps/api/src/rtk/rtk-catalog.ts (copied reference data). */

export const TRAINING_TYPES = ["VT", "FTT", "STT", "SAT", "WT"] as const;
export type TrainingType = (typeof TRAINING_TYPES)[number];

export type Stage = {
  key: string;
  name: string;
  ages: string;
  /** Recommended hours per week. */
  hours: { golf: number; athletics: number; mental: number };
  /** Share of competition in training + competition (percent). */
  competitionShare: number;
  /** Shares of the training types per year (percent). */
  trainingShares: Record<TrainingType, number>;
};

export const STAGES: Stage[] = [
  {
    key: "S1",
    name: "Bewegen & Ausprobieren",
    ages: "bis 6",
    hours: { golf: 2, athletics: 0, mental: 0 },
    competitionShare: 0,
    trainingShares: { VT: 0, FTT: 0, STT: 50, SAT: 50, WT: 0 },
  },
  {
    key: "S2",
    name: "Spielen & Üben lernen",
    ages: "6–9/11",
    hours: { golf: 9, athletics: 3, mental: 0 },
    competitionShare: 20,
    trainingShares: { VT: 30, FTT: 0, STT: 35, SAT: 35, WT: 0 },
  },
  {
    key: "S3",
    name: "Lernen & Trainieren",
    ages: "9/11–13/15",
    hours: { golf: 15, athletics: 4, mental: 2 },
    competitionShare: 35,
    trainingShares: { VT: 30, FTT: 20, STT: 20, SAT: 15, WT: 15 },
  },
  {
    key: "S4",
    name: "Spezialisieren",
    ages: "13/15–16/17",
    hours: { golf: 17, athletics: 5, mental: 2 },
    competitionShare: 40,
    trainingShares: { VT: 30, FTT: 15, STT: 20, SAT: 20, WT: 15 },
  },
  {
    key: "S5",
    name: "Vorbereiten der Höchstleistung",
    ages: "16/17–18/19",
    hours: { golf: 17, athletics: 5, mental: 2 },
    competitionShare: 40,
    trainingShares: { VT: 25, FTT: 10, STT: 20, SAT: 30, WT: 15 },
  },
  {
    key: "S6",
    name: "Investieren & Perfektionieren",
    ages: "18/19–21",
    hours: { golf: 26, athletics: 6, mental: 3 },
    competitionShare: 70,
    trainingShares: { VT: 25, FTT: 10, STT: 20, SAT: 35, WT: 10 },
  },
  {
    key: "S7",
    name: "Stabilisieren & Ausprägen",
    ages: "ab 21",
    hours: { golf: 26, athletics: 6, mental: 3 },
    competitionShare: 75,
    trainingShares: { VT: 25, FTT: 10, STT: 20, SAT: 35, WT: 10 },
  },
];

export function stageOf(key: string | null | undefined) {
  return STAGES.find((stage) => stage.key === key) ?? null;
}

export function isTrainingType(value: unknown): value is TrainingType {
  return (
    typeof value === "string" &&
    (TRAINING_TYPES as readonly string[]).includes(value)
  );
}

export const PRESSURE_KEYS = [
  "target",
  "precision",
  "speed",
  "variability",
  "complexity",
  "situationVariability",
  "situationComplexity",
  "mental",
  "physical",
] as const;

/** Technique/tactics building blocks (own selection and wording). */
export const MODULE_KEYS = [
  "read-lie",
  "distance-wind",
  "target-strategy",
  "club-choice",
  "visualise",
  "read-green",
  "pre-shot-routine",
  "focus-breathing",
  "emotions",
  "risk-reward",
  "grip",
  "alignment",
  "ball-position",
  "posture",
  "balance-stance",
  "slope",
  "grip-pressure",
  "tempo-rhythm",
  "swing-length",
  "rotation",
  "weight-shift",
  "path",
  "face-control",
  "speed-control",
  "low-point",
  "attack-angle",
  "face-impact",
  "strike",
  "finish",
  "post-shot-routine",
  "evaluate",
  "reset",
] as const;

export type TestDef = {
  key: string;
  name: string;
  group: "athletics" | "golf";
  unit: string;
  higherIsBetter: boolean;
  /** Decimal places when entering values. */
  decimals: number;
};

export const TESTS: TestDef[] = [
  {
    key: "push-ups-close",
    name: "Liegestütz eng",
    group: "athletics",
    unit: "Wdh.",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "pull-ups",
    name: "Klimmzüge",
    group: "athletics",
    unit: "Wdh.",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "plank",
    name: "Unterarmstütz",
    group: "athletics",
    unit: "s",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "side-plank",
    name: "Seitstütz (schwächere Seite)",
    group: "athletics",
    unit: "s",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "single-leg-bridge",
    name: "Single Leg Bridge (schwächere Seite)",
    group: "athletics",
    unit: "s",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "jump-reach",
    name: "Jump & Reach",
    group: "athletics",
    unit: "cm",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "broad-jump",
    name: "Standweitsprung",
    group: "athletics",
    unit: "cm",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "broad-jump-no-arms",
    name: "Standweitsprung ohne Arme",
    group: "athletics",
    unit: "cm",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "sit-up-throw",
    name: "Sit-up-Wurf (Medizinball)",
    group: "athletics",
    unit: "m",
    higherIsBetter: true,
    decimals: 1,
  },
  {
    key: "seated-chest-pass",
    name: "Seated Chest Pass",
    group: "athletics",
    unit: "m",
    higherIsBetter: true,
    decimals: 1,
  },
  {
    key: "shuttle-2x9",
    name: "Shuttle Run 2×9 m",
    group: "athletics",
    unit: "s",
    higherIsBetter: false,
    decimals: 2,
  },
  {
    key: "beep-test",
    name: "Beep-Test",
    group: "athletics",
    unit: "Stufe",
    higherIsBetter: true,
    decimals: 1,
  },
  {
    key: "clubhead-speed",
    name: "Schlägerkopfgeschwindigkeit Driver",
    group: "golf",
    unit: "km/h",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "trackman-mid-irons",
    name: "Launch-Monitor-Test mittlere Eisen (10 Schläge)",
    group: "golf",
    unit: "Punkte",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "putt-ladder",
    name: "Putt-Leiter 1–6 m (18 Putts)",
    group: "golf",
    unit: "gelocht",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "birdie-range",
    name: "Birdie-Range 2–4 m (10 Putts)",
    group: "golf",
    unit: "gelocht",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "lag-putting",
    name: "Lag-Putting 10–20 m (10 Putts in 1-m-Kreis)",
    group: "golf",
    unit: "Treffer",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "up-down-9",
    name: "Up & Down 9 Stationen",
    group: "golf",
    unit: "Saves",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "wedge-ladder",
    name: "Wedge-Leiter 30–70 m (10 Bälle in 5 m)",
    group: "golf",
    unit: "Treffer",
    higherIsBetter: true,
    decimals: 0,
  },
  {
    key: "bunker-10",
    name: "Grünbunker (10 Bälle in 3 m)",
    group: "golf",
    unit: "Treffer",
    higherIsBetter: true,
    decimals: 0,
  },
];

export function testOf(key: string) {
  return TESTS.find((test) => test.key === key) ?? null;
}

/** Criteria of the competence profile (groups as in the DGV profile). */
export const PROFILE_CRITERIA: { key: string; group: string; label: string }[] =
  [
    { key: "1.1", group: "Spielleistung", label: "Leistung" },
    { key: "1.2", group: "Spielleistung", label: "Schlagweiten" },
    {
      key: "1.3",
      group: "Spielleistung",
      label: "Zielgenauigkeit kurzes Spiel",
    },
    {
      key: "1.4",
      group: "Spielleistung",
      label: "Zielgenauigkeit langes Spiel",
    },
    { key: "2.1", group: "Technik", label: "Drive" },
    { key: "2.2", group: "Technik", label: "Fairwayhölzer" },
    { key: "2.3", group: "Technik", label: "Lange Eisen" },
    { key: "2.4", group: "Technik", label: "Mittlere Eisen" },
    { key: "2.5", group: "Technik", label: "Kurze Eisen" },
    { key: "2.6", group: "Technik", label: "Putten" },
    { key: "2.7", group: "Technik", label: "Chippen" },
    { key: "2.8", group: "Technik", label: "Pitchen" },
    { key: "2.9", group: "Technik", label: "Bunker" },
    { key: "2.10", group: "Technik", label: "Hanglagen" },
    { key: "2.11", group: "Technik", label: "Shapen" },
    { key: "2.12", group: "Technik", label: "Trouble Shots" },
    { key: "3.1", group: "Handlungskompetenz", label: "Game Plan" },
    { key: "3.2", group: "Handlungskompetenz", label: "Course Management" },
    { key: "3.3", group: "Handlungskompetenz", label: "Routinen" },
    {
      key: "3.4",
      group: "Handlungskompetenz",
      label: "Selbststeuerung unter Druck",
    },
    { key: "3.5", group: "Handlungskompetenz", label: "Antrieb" },
    { key: "3.6", group: "Handlungskompetenz", label: "Emotionsregulation" },
    { key: "3.7", group: "Handlungskompetenz", label: "Kognitive Regulation" },
    { key: "3.8", group: "Handlungskompetenz", label: "Energieregulation" },
    {
      key: "3.9",
      group: "Handlungskompetenz",
      label: "Transfer- und Umschaltfähigkeit",
    },
    { key: "3.10", group: "Handlungskompetenz", label: "Teamfähigkeit" },
    { key: "3.11", group: "Handlungskompetenz", label: "Zielorientierung" },
    { key: "3.12", group: "Handlungskompetenz", label: "Trainingsengagement" },
    { key: "4.1", group: "Kondition", label: "Kraft" },
    { key: "4.2", group: "Kondition", label: "Ausdauer" },
    { key: "4.3", group: "Kondition", label: "Beweglichkeit" },
    { key: "4.4", group: "Kondition", label: "Koordination" },
    { key: "4.5", group: "Kondition", label: "Golfspezifische Kopplung" },
    { key: "4.6", group: "Kondition", label: "Gesundheitsbewusstsein" },
    { key: "5.1", group: "Leistungsperspektive", label: "Kurzfristig" },
    {
      key: "5.2",
      group: "Leistungsperspektive",
      label: "Mittel- und langfristig",
    },
  ];

// ─── Labels ────────────────────────────────────────────────────────────────

export const TRAINING_TYPE_INFO: Record<
  TrainingType,
  { label: string; short: string; color: string; text: string }
> = {
  VT: {
    label: "Vorbereitungstraining",
    short: "Warm-up",
    color: "bg-slate-400",
    text: "Get body and mind ready, set the goal of the session.",
  },
  FTT: {
    label: "Fehlerbehebungs- & Techniktraining",
    short: "Technique",
    color: "bg-sky-500",
    text: "Learn or fix one technical element, slowly and with feedback.",
  },
  STT: {
    label: "Stabilisierungstraining",
    short: "Stabilise",
    color: "bg-emerald-500",
    text: "Repeat the movement at full speed until it is reliable.",
  },
  SAT: {
    label: "Situatives Anpassungstraining",
    short: "Adapt",
    color: "bg-amber-500",
    text: "Changing targets, lies and shots – every ball is different.",
  },
  WT: {
    label: "Wettkampftraining",
    short: "Compete",
    color: "bg-rose-500",
    text: "Score, rules and pressure like in a tournament.",
  },
};

export const PRESSURE_LABEL: Record<(typeof PRESSURE_KEYS)[number], string> = {
  target: "Target",
  precision: "Precision",
  speed: "Speed",
  variability: "Variability",
  complexity: "Complexity",
  situationVariability: "Changing situations",
  situationComplexity: "Complex situations",
  mental: "Mental pressure",
  physical: "Physical load",
};

export const MODULE_LABEL: Record<(typeof MODULE_KEYS)[number], string> = {
  "read-lie": "Read the lie",
  "distance-wind": "Distance & wind",
  "target-strategy": "Target & strategy",
  "club-choice": "Club choice",
  visualise: "Visualise",
  "read-green": "Read the green",
  "pre-shot-routine": "Pre-shot routine",
  "focus-breathing": "Focus & breathing",
  emotions: "Emotions",
  "risk-reward": "Risk & reward",
  grip: "Grip",
  alignment: "Alignment",
  "ball-position": "Ball position",
  posture: "Posture",
  "balance-stance": "Balance & stance",
  slope: "Slopes",
  "grip-pressure": "Grip pressure",
  "tempo-rhythm": "Tempo & rhythm",
  "swing-length": "Swing length",
  rotation: "Rotation",
  "weight-shift": "Weight shift",
  path: "Swing path",
  "face-control": "Face control",
  "speed-control": "Speed control",
  "low-point": "Low point",
  "attack-angle": "Attack angle",
  "face-impact": "Impact on the face",
  strike: "Strike",
  finish: "Finish",
  "post-shot-routine": "Post-shot routine",
  evaluate: "Evaluate",
  reset: "Reset",
};

export const CATEGORY_LABEL = {
  golf: "Golf",
  athletics: "Athletics",
  mental: "Mental",
} as const;

export const CRITERIA_GROUPS = [
  ...new Set(PROFILE_CRITERIA.map((c) => c.group)),
];

// ─── Types ─────────────────────────────────────────────────────────────────

export type LessonSection = {
  id: string;
  type: TrainingType | null;
  minutes: number;
  title: string;
  goal: string | null;
  content: string | null;
};

export type LessonVariant = { level: "easier" | "harder"; text: string };

export type Overview = {
  player: { id: string; firstName: string | null; lastName: string | null };
  canEditStage: boolean;
  stage: string | null;
  weeks: number;
  target: {
    hours: Stage["hours"];
    competitionShare: number;
    trainingShares: Record<TrainingType, number>;
  } | null;
  actual: {
    hours: Stage["hours"];
    trainingShares: Record<TrainingType, number>;
    typedHours: number;
    openHours: number;
    trainingDays: number;
    competitionDays: number;
    competitionShare: number;
  };
};

export type TestResult = {
  id: string;
  playerId: string;
  enteredById: string;
  enteredBy: { id: string; firstName: string | null; lastName: string | null };
  testKey: string;
  value: number;
  measuredOn: string;
  note: string | null;
};

export type TeamTests = {
  team: { id: string; name: string };
  players: { id: string; firstName: string | null; lastName: string | null }[];
  latest: Record<string, Record<string, { value: number; measuredOn: string }>>;
};

export type Rating = {
  value: number | null;
  trend: "up" | "flat" | "down" | null;
};

export type ProfileListItem = {
  id: string;
  title: string;
  periodFrom: string;
  periodTo: string;
  status: "DRAFT" | "SHARED";
  updatedAt: string;
  coach: { id: string; firstName: string | null; lastName: string | null };
};

export type ProfileStats = {
  rounds: number;
  avgScore18: number | null;
  toParPer18: number | null;
  fairwayPct: number | null;
  girPct: number | null;
  puttsPer18: number | null;
  puttsPerGir: number | null;
  sandSavePct: number | null;
  upDownPct: number | null;
  upDownShortPct: number | null;
  upDownMidPct: number | null;
  birdieRangePct: number | null;
  birdiesPer18: number | null;
};

export type Profile = {
  id: string;
  playerId: string;
  coachId: string;
  title: string;
  periodFrom: string;
  periodTo: string;
  ratings: Record<string, Rating>;
  summary: string | null;
  focus: string | null;
  trainingGoalReached: boolean | null;
  status: "DRAFT" | "SHARED";
  canEdit: boolean;
  coach: { id: string; firstName: string | null; lastName: string | null };
  player: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    developmentStage: string | null;
  };
  previousPeriod: { from: string; to: string };
  stats: { current: ProfileStats; previous: ProfileStats };
  tests: Record<string, { current: number | null; previous: number | null }>;
};

// ─── API ───────────────────────────────────────────────────────────────────

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      (data && typeof data.message === "string" && data.message) ||
        `Request failed (${res.status})`,
    );
  }
  return data as T;
}

const q = (playerId?: string | null) =>
  playerId ? `?playerId=${encodeURIComponent(playerId)}` : "";

export const rtkApi = {
  overview: (playerId?: string | null, weeks = 4) => {
    const params = new URLSearchParams({ weeks: String(weeks) });
    if (playerId) params.set("playerId", playerId);
    try {
      params.set("tz", Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch {
      /* default zone */
    }
    return call<Overview>(`/api/rtk/overview?${params}`);
  },
  setStage: (playerId: string, stage: string | null) =>
    call<{ stage: string | null }>(
      `/api/rtk/stage/${encodeURIComponent(playerId)}`,
      {
        method: "PUT",
        body: JSON.stringify({ stage }),
      },
    ),
  tests: (playerId?: string | null) =>
    call<{
      player: { id: string; firstName: string | null; lastName: string | null };
      canEdit: boolean;
      results: TestResult[];
    }>(`/api/rtk/tests${q(playerId)}`),
  teamTests: (teamId: string) =>
    call<TeamTests>(`/api/rtk/tests/team/${encodeURIComponent(teamId)}`),
  addTest: (input: {
    playerId?: string;
    testKey: string;
    value: number | string;
    measuredOn: string;
    note?: string | null;
  }) =>
    call<TestResult>("/api/rtk/tests", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  addTestBatch: (input: {
    testKey: string;
    measuredOn: string;
    entries: { playerId: string; value: string }[];
  }) =>
    call<{ added: number }>("/api/rtk/tests/batch", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  removeTest: (id: string) =>
    call<{ ok: true }>(`/api/rtk/tests/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  profiles: (playerId?: string | null) =>
    call<{
      player: { id: string; firstName: string | null; lastName: string | null };
      canCreate: boolean;
      profiles: ProfileListItem[];
    }>(`/api/rtk/profiles${q(playerId)}`),
  profile: (id: string) =>
    call<Profile>(`/api/rtk/profiles/${encodeURIComponent(id)}`),
  createProfile: (input: {
    playerId: string;
    periodFrom: string;
    periodTo: string;
    title?: string;
  }) =>
    call<{ id: string }>("/api/rtk/profiles", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  updateProfile: (id: string, input: Partial<Omit<Profile, "stats">>) =>
    call<{ ok: true }>(`/api/rtk/profiles/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  removeProfile: (id: string) =>
    call<{ ok: true }>(`/api/rtk/profiles/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
};

/** "75" → "75 s" with the unit of the test. */
export function formatTestValue(
  testKey: string,
  value: number | null | undefined,
) {
  if (value === null || value === undefined) return "–";
  const test = testOf(testKey);
  if (!test) return String(value);
  return `${value.toLocaleString(undefined, { maximumFractionDigits: test.decimals })} ${test.unit}`;
}

/** Is `current` better than `previous` for this test? */
export function testTrend(
  testKey: string,
  current: number | null,
  previous: number | null,
) {
  if (current === null || previous === null || current === previous)
    return "flat" as const;
  const better =
    (testOf(testKey)?.higherIsBetter ?? true)
      ? current > previous
      : current < previous;
  return better ? ("up" as const) : ("down" as const);
}

import type { Person } from "@/lib/game";

export type RoundKind = "TOURNAMENT" | "PRACTICE";

export const COUNT_FIELDS = [
  "fairwaysHit",
  "fairwaysTotal",
  "greensInReg",
  "putts",
  "puttsOnGir",
  "onePutts",
  "threePutts",
  "sandAttempts",
  "sandSaves",
  "upDownAttempts",
  "upDownSaves",
  "upDownShortAttempts",
  "upDownShortSaves",
  "upDownMidAttempts",
  "upDownMidSaves",
  "birdieRangePutts",
  "birdieRangeHoled",
  "penalties",
  "eagles",
  "birdies",
  "pars",
  "bogeys",
  "doubleBogeys",
  "worse",
] as const;
export type CountField = (typeof COUNT_FIELDS)[number];

export const SCORING_FIELDS: {
  key: CountField;
  label: string;
  short: string;
  color: string;
}[] = [
  {
    key: "eagles",
    label: "Eagles or better",
    short: "Eagle",
    color: "bg-amber-400",
  },
  { key: "birdies", label: "Birdies", short: "Birdie", color: "bg-rose-500" },
  { key: "pars", label: "Pars", short: "Par", color: "bg-emerald-500" },
  { key: "bogeys", label: "Bogeys", short: "Bogey", color: "bg-sky-500" },
  {
    key: "doubleBogeys",
    label: "Double bogeys",
    short: "Double",
    color: "bg-indigo-500",
  },
  { key: "worse", label: "Worse", short: "Worse", color: "bg-slate-500" },
];

export type Round = {
  id: string;
  playerId: string;
  enteredById: string;
  enteredBy: Person;
  tournamentId: string | null;
  tournament: { id: string; title: string; location: string | null } | null;
  kind: RoundKind;
  playedOn: string;
  course: string | null;
  holes: number;
  score: number;
  par: number | null;
  conditions: string | null;
  temperatureC: number | null;
  notes: string | null;
  createdAt: string;
} & Record<CountField, number | null>;

export type RoundSummary = {
  rounds: number;
  avgScore18: number | null;
  avgScore9: number | null;
  bestScore18: number | null;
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
  penaltiesPer18: number | null;
  birdiesPer18: number | null;
  doublesPer18: number | null;
  threePuttsPer18: number | null;
};

export type OpenTournament = {
  id: string;
  title: string;
  location: string | null;
  startTime: string;
  endTime: string;
};

export type RoundsData = {
  player: Person;
  viewerRole: "COACH" | "PLAYER";
  canEdit: boolean;
  rounds: Round[];
  summary: { last5: RoundSummary; last20: RoundSummary; all: RoundSummary };
  openTournaments: OpenTournament[];
};

/** What the form sends (numbers or null). */
export type RoundInput = {
  playerId?: string;
  kind: RoundKind;
  playedOn: string;
  course: string | null;
  holes: 9 | 18;
  score: number | null;
  par: number | null;
  conditions: string | null;
  temperatureC: number | null;
  notes: string | null;
  tournamentId: string | null;
} & Record<CountField, number | null>;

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

export const roundsApi = {
  list: (playerId?: string | null) =>
    call<RoundsData>(
      `/api/rounds${playerId ? `?playerId=${encodeURIComponent(playerId)}` : ""}`,
    ),
  create: (input: RoundInput) =>
    call<Round>("/api/rounds", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, input: RoundInput) =>
    call<Round>(`/api/rounds/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    call<{ ok: true }>(`/api/rounds/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
};

export function toParLabel(score: number, par: number | null) {
  if (par === null) return null;
  const diff = score - par;
  return diff === 0 ? "E" : diff > 0 ? `+${diff}` : String(diff);
}

export function formatDay(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Today in the browser's time zone as YYYY-MM-DD. */
export function todayIso(now = new Date()) {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function emptyRound(holes: 9 | 18 = 18): RoundInput {
  return {
    kind: "PRACTICE",
    playedOn: todayIso(),
    course: null,
    holes,
    score: null,
    par: holes === 18 ? 72 : 36,
    conditions: null,
    temperatureC: null,
    notes: null,
    tournamentId: null,
    ...(Object.fromEntries(COUNT_FIELDS.map((key) => [key, null])) as Record<
      CountField,
      null
    >),
  };
}

export function roundToInput(round: Round): RoundInput {
  return {
    kind: round.kind,
    playedOn: round.playedOn,
    course: round.course,
    holes: round.holes === 9 ? 9 : 18,
    score: round.score,
    par: round.par,
    conditions: round.conditions,
    temperatureC: round.temperatureC,
    notes: round.notes,
    tournamentId: round.tournamentId,
    ...(Object.fromEntries(
      COUNT_FIELDS.map((key) => [key, round[key]]),
    ) as Record<CountField, number | null>),
  };
}

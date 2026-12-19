/**
 * Pure rules for round statistics: checking the input and the averages.
 * No database access here, so the rules are easy to test.
 */

export const ROUND_KINDS = ['TOURNAMENT', 'PRACTICE'] as const;
export type RoundKind = (typeof ROUND_KINDS)[number];

/** Number fields of a round besides score/holes/par. */
export const COUNT_FIELDS = [
  'fairwaysHit',
  'fairwaysTotal',
  'greensInReg',
  'putts',
  'puttsOnGir',
  'onePutts',
  'threePutts',
  'sandAttempts',
  'sandSaves',
  'upDownAttempts',
  'upDownSaves',
  'upDownShortAttempts',
  'upDownShortSaves',
  'upDownMidAttempts',
  'upDownMidSaves',
  'birdieRangePutts',
  'birdieRangeHoled',
  'penalties',
  'eagles',
  'birdies',
  'pars',
  'bogeys',
  'doubleBogeys',
  'worse',
] as const;
export type CountField = (typeof COUNT_FIELDS)[number];

export const SCORING_FIELDS = [
  'eagles',
  'birdies',
  'pars',
  'bogeys',
  'doubleBogeys',
  'worse',
] as const;

export type RoundValues = {
  kind: RoundKind;
  playedOn: Date;
  course: string | null;
  holes: 9 | 18;
  score: number;
  par: number | null;
  conditions: string | null;
  temperatureC: number | null;
  notes: string | null;
  tournamentId: string | null;
} & Record<CountField, number | null>;

export class RoundInputError extends Error {}

const MAX_TEXT = { course: 100, conditions: 60, notes: 1000 } as const;

function text(value: unknown, field: keyof typeof MAX_TEXT): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new RoundInputError(`${field} must be text`);
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > MAX_TEXT[field]) {
    throw new RoundInputError(
      `${field} can have at most ${MAX_TEXT[field]} characters`,
    );
  }
  return trimmed;
}

function int(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number | null {
  if (value === undefined || value === null || value === '') return null;
  const number = typeof value === 'string' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isInteger(number)) {
    throw new RoundInputError(`${field} must be a whole number`);
  }
  if (number < min || number > max) {
    throw new RoundInputError(`${field} must be between ${min} and ${max}`);
  }
  return number;
}

/** "YYYY-MM-DD" → Date at 00:00 UTC (stored as a date). */
export function parseDay(value: unknown, today: Date): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new RoundInputError('Enter the date as YYYY-MM-DD');
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new RoundInputError('The date does not exist');
  }
  // One day of slack for time zones.
  if (date.getTime() > today.getTime() + 36 * 3_600_000) {
    throw new RoundInputError('The round cannot be in the future');
  }
  if (date.getUTCFullYear() < 1990) {
    throw new RoundInputError('The date is too far in the past');
  }
  return date;
}

/**
 * Checks a full round (create) and returns clean values.
 * Rules: every count fits the number of holes, saves never exceed attempts,
 * the score distribution adds up to at most the number of holes.
 */
export function parseRound(input: unknown, today = new Date()): RoundValues {
  if (!input || typeof input !== 'object') {
    throw new RoundInputError('Round data missing');
  }
  const raw = input as Record<string, unknown>;
  const holesValue = int(raw.holes ?? 18, 'Holes', 9, 18);
  if (holesValue !== 9 && holesValue !== 18) {
    throw new RoundInputError('A round has 9 or 18 holes');
  }
  const holes = holesValue;
  const kind = (raw.kind ?? 'PRACTICE') as RoundKind;
  if (!ROUND_KINDS.includes(kind)) {
    throw new RoundInputError('Unknown round type');
  }
  const score = int(raw.score, 'Score', holes, holes * 12);
  if (score === null) throw new RoundInputError('Enter the score');
  const par = int(raw.par, 'Par', holes * 3, holes * 5);

  const counts = {} as Record<CountField, number | null>;
  for (const field of COUNT_FIELDS) {
    const max = field === 'putts' ? holes * 6 : holes;
    counts[field] = int(raw[field], label(field), 0, max);
  }
  // Fairways: hit without a total → a typical number of par 4/5 holes.
  if (counts.fairwaysHit !== null && counts.fairwaysTotal === null) {
    counts.fairwaysTotal = holes === 18 ? 14 : 7;
  }
  pair(counts, 'fairwaysHit', 'fairwaysTotal', 'Fairways hit');
  pair(counts, 'sandSaves', 'sandAttempts', 'Sand saves');
  pair(counts, 'upDownSaves', 'upDownAttempts', 'Up & down saves');
  pair(
    counts,
    'upDownShortSaves',
    'upDownShortAttempts',
    'Up & down saves within 30 m',
  );
  pair(
    counts,
    'upDownMidSaves',
    'upDownMidAttempts',
    'Up & down saves 30–70 m',
  );
  pair(counts, 'birdieRangeHoled', 'birdieRangePutts', 'Holed putts 2–4 m');
  if (
    counts.puttsOnGir !== null &&
    (counts.greensInReg === null || counts.putts === null)
  ) {
    throw new RoundInputError(
      'Putts on GIR need greens in regulation and putts',
    );
  }
  if (
    counts.puttsOnGir !== null &&
    counts.putts !== null &&
    counts.puttsOnGir > counts.putts
  ) {
    throw new RoundInputError('Putts on GIR cannot be more than all putts');
  }
  if (
    counts.puttsOnGir !== null &&
    counts.greensInReg !== null &&
    counts.puttsOnGir < counts.greensInReg
  ) {
    throw new RoundInputError(
      'Every green in regulation needs at least one putt',
    );
  }
  const putting = (counts.onePutts ?? 0) + (counts.threePutts ?? 0);
  if (putting > holes) {
    throw new RoundInputError(
      'One-putts and three-putts are more than the holes',
    );
  }
  const scoring = SCORING_FIELDS.reduce(
    (sum, field) => sum + (counts[field] ?? 0),
    0,
  );
  if (scoring > holes) {
    throw new RoundInputError(
      `Eagles to worse add up to ${scoring} – more than ${holes} holes`,
    );
  }
  if (score < (counts.putts ?? 0)) {
    throw new RoundInputError('The score cannot be lower than the putts');
  }

  const tournamentId =
    typeof raw.tournamentId === 'string' && raw.tournamentId
      ? raw.tournamentId
      : null;

  return {
    kind: tournamentId ? 'TOURNAMENT' : kind,
    playedOn: parseDay(raw.playedOn, today),
    course: text(raw.course, 'course'),
    holes,
    score,
    par,
    conditions: text(raw.conditions, 'conditions'),
    temperatureC: int(raw.temperatureC, 'Temperature', -20, 50),
    notes: text(raw.notes, 'notes'),
    tournamentId,
    ...counts,
  };
}

function pair(
  counts: Record<CountField, number | null>,
  part: CountField,
  whole: CountField,
  name: string,
) {
  const a = counts[part];
  const b = counts[whole];
  if (a !== null && b !== null && a > b) {
    throw new RoundInputError(`${name} cannot be more than the attempts`);
  }
  if (a !== null && b === null) {
    throw new RoundInputError(`${name} need the number of attempts`);
  }
}

function label(field: string) {
  return field
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (char) => char.toUpperCase());
}

type RoundForStats = {
  holes: number;
  score: number;
  par: number | null;
} & Partial<Record<CountField, number | null>>;

function ratio(part: number, whole: number) {
  return whole > 0 ? part / whole : null;
}

function round1(value: number | null) {
  return value === null ? null : Math.round(value * 10) / 10;
}

/**
 * Averages over rounds. Percentages pool all rounds that have the value
 * (so a 9-hole round counts half). "per18" values are scaled to 18 holes.
 */
export function summarize(rounds: RoundForStats[]) {
  const with18 = rounds.filter((round) => round.holes === 18);
  const with9 = rounds.filter((round) => round.holes === 9);
  const sum = (
    list: RoundForStats[],
    pick: (round: RoundForStats) => number | null | undefined,
  ) => {
    let total = 0;
    let holes = 0;
    let count = 0;
    for (const round of list) {
      const value = pick(round);
      if (value === null || value === undefined) continue;
      total += value;
      holes += round.holes;
      count += 1;
    }
    return { total, holes, count };
  };
  const avg = (list: RoundForStats[]) =>
    list.length
      ? round1(list.reduce((acc, round) => acc + round.score, 0) / list.length)
      : null;

  const toPar = sum(rounds, (round) =>
    round.par === null ? null : round.score - round.par,
  );
  const fwHit = sum(rounds, (round) =>
    round.fairwaysTotal == null ? null : (round.fairwaysHit ?? null),
  );
  const fwTotal = sum(rounds, (round) =>
    round.fairwaysHit == null ? null : (round.fairwaysTotal ?? null),
  );
  const gir = sum(rounds, (round) => round.greensInReg);
  const putts = sum(rounds, (round) => round.putts);
  const puttsOnGir = sum(rounds, (round) =>
    round.greensInReg ? round.puttsOnGir : null,
  );
  const girForPutts = sum(rounds, (round) =>
    round.puttsOnGir != null ? round.greensInReg : null,
  );
  const sandSaves = sum(rounds, (round) => round.sandSaves);
  const sandAttempts = sum(rounds, (round) =>
    round.sandSaves == null ? null : round.sandAttempts,
  );
  const upDown = sum(rounds, (round) => round.upDownSaves);
  const upDownAttempts = sum(rounds, (round) =>
    round.upDownSaves == null ? null : round.upDownAttempts,
  );
  const pairOf = (save: CountField, attempts: CountField) => {
    const saves = sum(rounds, (round) => round[save]);
    const tries = sum(rounds, (round) =>
      round[save] == null ? null : round[attempts],
    );
    return ratio(saves.total, tries.total);
  };
  const penalties = sum(rounds, (round) => round.penalties);
  const birdies = sum(rounds, (round) =>
    round.birdies == null && round.eagles == null
      ? null
      : (round.birdies ?? 0) + (round.eagles ?? 0),
  );
  const doubles = sum(rounds, (round) =>
    round.doubleBogeys == null && round.worse == null
      ? null
      : (round.doubleBogeys ?? 0) + (round.worse ?? 0),
  );
  const threePutts = sum(rounds, (round) => round.threePutts);

  const pct = (value: number | null) =>
    value === null ? null : Math.round(value * 100);
  const per18 = (part: { total: number; holes: number }) =>
    part.holes ? round1((part.total / part.holes) * 18) : null;

  return {
    rounds: rounds.length,
    avgScore18: avg(with18),
    avgScore9: avg(with9),
    bestScore18: with18.length
      ? Math.min(...with18.map((round) => round.score))
      : null,
    toParPer18: per18(toPar),
    fairwayPct: pct(ratio(fwHit.total, fwTotal.total)),
    girPct: pct(ratio(gir.total, gir.holes)),
    puttsPer18: per18(putts),
    puttsPerGir:
      girForPutts.total > 0
        ? round1(puttsOnGir.total / girForPutts.total)
        : null,
    sandSavePct: pct(ratio(sandSaves.total, sandAttempts.total)),
    upDownPct: pct(ratio(upDown.total, upDownAttempts.total)),
    upDownShortPct: pct(pairOf('upDownShortSaves', 'upDownShortAttempts')),
    upDownMidPct: pct(pairOf('upDownMidSaves', 'upDownMidAttempts')),
    birdieRangePct: pct(pairOf('birdieRangeHoled', 'birdieRangePutts')),
    penaltiesPer18: per18(penalties),
    birdiesPer18: per18(birdies),
    doublesPer18: per18(doubles),
    threePuttsPer18: per18(threePutts),
  };
}

export type RoundSummary = ReturnType<typeof summarize>;

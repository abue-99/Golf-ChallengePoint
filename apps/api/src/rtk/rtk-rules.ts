/**
 * Pure rules for the DGV framework features: lesson sections and variants,
 * splitting training minutes into categories/training types and the
 * actual-vs-target overview. No database access (unit-tested).
 */
import {
  isTrainingType,
  MODULE_KEYS,
  PRESSURE_KEYS,
  stageOf,
  TRAINING_TYPES,
  type TrainingType,
} from './rtk-catalog';

export class RtkInputError extends Error {}

export type LessonSection = {
  id: string;
  type: TrainingType | null;
  minutes: number;
  title: string;
  goal: string | null;
  content: string | null;
};

export type LessonVariant = { level: 'easier' | 'harder'; text: string };

function str(value: unknown, field: string, max: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string')
    throw new RtkInputError(`${field} must be text`);
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > max) {
    throw new RtkInputError(`${field} can have at most ${max} characters`);
  }
  return trimmed;
}

export function cleanTrainingType(value: unknown): TrainingType | null {
  if (value === undefined || value === null || value === '') return null;
  if (!isTrainingType(value)) {
    throw new RtkInputError(
      `Training type must be ${TRAINING_TYPES.join(', ')}`,
    );
  }
  return value;
}

/** Lesson parts: at most 12, each with type, minutes, title, goal, content. */
export function cleanSections(input: unknown): LessonSection[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) throw new RtkInputError('Sections must be a list');
  if (input.length > 12)
    throw new RtkInputError('A lesson has at most 12 parts');
  return input.map((raw, index) => {
    if (!raw || typeof raw !== 'object') {
      throw new RtkInputError('Invalid lesson part');
    }
    const part = raw as Record<string, unknown>;
    const title = str(part.title, 'Part title', 80);
    if (!title) throw new RtkInputError(`Part ${index + 1} needs a title`);
    const minutes = Number(part.minutes ?? 0);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 240) {
      throw new RtkInputError('Minutes of a part must be 0–240');
    }
    const id =
      typeof part.id === 'string' && /^[\w-]{1,40}$/.test(part.id)
        ? part.id
        : `p${index + 1}`;
    return {
      id,
      type: cleanTrainingType(part.type),
      minutes,
      title,
      goal: str(part.goal, 'Part goal', 300),
      content: str(part.content, 'Part content', 3000),
    };
  });
}

/** Easier/harder variants: at most 6. */
export function cleanVariants(input: unknown): LessonVariant[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) throw new RtkInputError('Variants must be a list');
  if (input.length > 6) throw new RtkInputError('At most 6 variants');
  return input.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const variant = raw as Record<string, unknown>;
    if (variant.level !== 'easier' && variant.level !== 'harder') {
      throw new RtkInputError('A variant is "easier" or "harder"');
    }
    const text = str(variant.text, 'Variant', 400);
    return text ? [{ level: variant.level, text }] : [];
  });
}

/** Keeps known tag keys only (order kept, no duplicates). */
export function cleanTags(
  input: unknown,
  kind: 'module' | 'pressure',
): string[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) throw new RtkInputError('Tags must be a list');
  const known: readonly string[] =
    kind === 'module' ? MODULE_KEYS : PRESSURE_KEYS;
  return [
    ...new Set(input.filter((tag): tag is string => known.includes(tag))),
  ];
}

/** "Warm-up · VT · 20 min" lines for the mission checklist. */
export function exercisesFromSections(sections: LessonSection[]) {
  return sections
    .map((section) =>
      [
        section.title,
        section.type,
        section.minutes ? `${section.minutes} min` : null,
      ]
        .filter(Boolean)
        .join(' · '),
    )
    .join('\n');
}

export function sectionMinutes(sections: LessonSection[]) {
  return sections.reduce((sum, section) => sum + section.minutes, 0);
}

export type Category = 'golf' | 'athletics' | 'mental';

export function categoryOf(focusArea: string | null | undefined): Category {
  if (focusArea === 'FITNESS') return 'athletics';
  if (focusArea === 'MENTAL') return 'mental';
  return 'golf';
}

export type TypeMinutes = Record<TrainingType | 'open', number>;

export function emptyTypeMinutes(): TypeMinutes {
  return { VT: 0, FTT: 0, STT: 0, SAT: 0, WT: 0, open: 0 };
}

/**
 * Splits `minutes` of a lesson into training types: by its parts (scaled
 * to the minutes actually spent), else all to the main type, else "open".
 */
export function splitByType(
  minutes: number,
  lesson: { trainingType?: string | null; sections?: unknown } | null,
): TypeMinutes {
  const result = emptyTypeMinutes();
  if (minutes <= 0) return result;
  const sections = Array.isArray(lesson?.sections)
    ? (lesson.sections as Partial<LessonSection>[])
    : [];
  const typed = sections.filter((section) => (section.minutes ?? 0) > 0);
  const total = typed.reduce((sum, section) => sum + (section.minutes ?? 0), 0);
  if (total > 0) {
    for (const section of typed) {
      const share = ((section.minutes ?? 0) / total) * minutes;
      const type = isTrainingType(section.type)
        ? section.type
        : isTrainingType(lesson?.trainingType)
          ? lesson.trainingType
          : 'open';
      result[type] += share;
    }
    return result;
  }
  const main = isTrainingType(lesson?.trainingType)
    ? lesson.trainingType
    : 'open';
  result[main] += minutes;
  return result;
}

export type ActivityItem = {
  day: string;
  minutes: number;
  focusArea: string | null;
  lesson: { trainingType?: string | null; sections?: unknown } | null;
};

/**
 * Actual numbers of a period against the stage's targets.
 * `weeks` scales the minutes to hours per week.
 */
export function buildOverview(input: {
  stage: string | null;
  weeks: number;
  items: ActivityItem[];
  competitionDays: string[];
}) {
  const stage = stageOf(input.stage);
  const byCategory: Record<Category, number> = {
    golf: 0,
    athletics: 0,
    mental: 0,
  };
  const byType = emptyTypeMinutes();
  const trainingDays = new Set<string>();
  for (const item of input.items) {
    if (item.minutes <= 0) continue;
    const category = categoryOf(item.focusArea);
    byCategory[category] += item.minutes;
    trainingDays.add(item.day);
    if (category === 'golf') {
      const split = splitByType(item.minutes, item.lesson);
      for (const key of Object.keys(split) as (keyof TypeMinutes)[]) {
        byType[key] += split[key];
      }
    }
  }
  const perWeek = (minutes: number) =>
    Math.round((minutes / 60 / Math.max(1, input.weeks)) * 10) / 10;
  const competitionDays = new Set(input.competitionDays);
  const typedTotal = TRAINING_TYPES.reduce(
    (sum, type) => sum + byType[type],
    0,
  );
  const days = trainingDays.size + competitionDays.size;
  return {
    stage: stage?.key ?? null,
    weeks: input.weeks,
    target: stage
      ? {
          hours: stage.hours,
          competitionShare: stage.competitionShare,
          trainingShares: stage.trainingShares,
        }
      : null,
    actual: {
      hours: {
        golf: perWeek(byCategory.golf),
        athletics: perWeek(byCategory.athletics),
        mental: perWeek(byCategory.mental),
      },
      /** Shares of the golf minutes with a known training type (percent). */
      trainingShares: Object.fromEntries(
        TRAINING_TYPES.map((type) => [
          type,
          typedTotal ? Math.round((byType[type] / typedTotal) * 100) : 0,
        ]),
      ) as Record<TrainingType, number>,
      typedHours: perWeek(typedTotal),
      openHours: perWeek(byType.open),
      trainingDays: trainingDays.size,
      competitionDays: competitionDays.size,
      competitionShare: days
        ? Math.round((competitionDays.size / days) * 100)
        : 0,
    },
  };
}

/** Rating of a profile criterion: −3…+3 with trend. */
export function cleanRatings(input: unknown, keys: string[]) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new RtkInputError('Ratings must be an object');
  }
  const result: Record<string, { value: number | null; trend: string | null }> =
    {};
  for (const [key, raw] of Object.entries(input as Record<string, unknown>)) {
    if (!keys.includes(key) || !raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    const value =
      entry.value === null || entry.value === undefined || entry.value === ''
        ? null
        : Number(entry.value);
    if (
      value !== null &&
      (!Number.isInteger(value) || value < -3 || value > 3)
    ) {
      throw new RtkInputError('Ratings go from −3 to +3');
    }
    const trend =
      entry.trend === 'up' || entry.trend === 'flat' || entry.trend === 'down'
        ? entry.trend
        : null;
    if (value !== null || trend) result[key] = { value, trend };
  }
  return result;
}

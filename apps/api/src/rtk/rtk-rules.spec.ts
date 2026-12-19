import {
  buildOverview,
  cleanRatings,
  cleanSections,
  cleanTags,
  cleanVariants,
  exercisesFromSections,
  RtkInputError,
  splitByType,
} from './rtk-rules';
import { PROFILE_CRITERIA, STAGES, TRAINING_TYPES } from './rtk-catalog';
import { STARTER_LESSONS } from './rtk-starter-lessons';

describe('rtk rules', () => {
  it('cleans lesson parts and builds the checklist', () => {
    const sections = cleanSections([
      { title: ' Warm-up ', type: 'VT', minutes: 20 },
      { title: 'Technik', type: 'FTT', minutes: '25', content: 'Kontakt' },
    ]);
    expect(sections).toEqual([
      {
        id: 'p1',
        type: 'VT',
        minutes: 20,
        title: 'Warm-up',
        goal: null,
        content: null,
      },
      {
        id: 'p2',
        type: 'FTT',
        minutes: 25,
        title: 'Technik',
        goal: null,
        content: 'Kontakt',
      },
    ]);
    expect(exercisesFromSections(sections)).toBe(
      'Warm-up · VT · 20 min\nTechnik · FTT · 25 min',
    );
  });

  it('rejects invalid parts', () => {
    expect(() => cleanSections([{ title: '', minutes: 5 }])).toThrow(
      RtkInputError,
    );
    expect(() => cleanSections([{ title: 'A', type: 'XX' }])).toThrow(
      RtkInputError,
    );
    expect(() => cleanSections([{ title: 'A', minutes: 999 }])).toThrow(
      RtkInputError,
    );
    expect(() => cleanVariants([{ level: 'other', text: 'x' }])).toThrow(
      RtkInputError,
    );
  });

  it('keeps only known tags', () => {
    expect(cleanTags(['mental', 'nope', 'mental'], 'pressure')).toEqual([
      'mental',
    ]);
  });

  it('splits minutes by parts, scaled to the time spent', () => {
    const split = splitByType(60, {
      trainingType: 'SAT',
      sections: [
        { type: 'VT', minutes: 10 },
        { type: null, minutes: 20 },
      ],
    });
    expect(split.VT).toBeCloseTo(20);
    expect(split.SAT).toBeCloseTo(40);
    expect(splitByType(30, null).open).toBe(30);
  });

  it('builds actual vs. target', () => {
    const overview = buildOverview({
      stage: 'S4',
      weeks: 2,
      items: [
        {
          day: '2026-12-01',
          minutes: 120,
          focusArea: 'LONG_GAME',
          lesson: { trainingType: 'STT' },
        },
        { day: '2026-12-02', minutes: 60, focusArea: 'FITNESS', lesson: null },
        { day: '2026-12-02', minutes: 60, focusArea: 'MENTAL', lesson: null },
      ],
      competitionDays: ['2026-12-05', '2026-12-06'],
    });
    expect(overview.target?.hours).toEqual({
      golf: 17,
      athletics: 5,
      mental: 2,
    });
    expect(overview.actual.hours).toEqual({
      golf: 1,
      athletics: 0.5,
      mental: 0.5,
    });
    expect(overview.actual.trainingShares.STT).toBe(100);
    expect(overview.actual.competitionShare).toBe(50);
  });

  it('checks profile ratings', () => {
    expect(
      cleanRatings({ '2.6': { value: 2, trend: 'up' }, x: { value: 1 } }, [
        '2.6',
      ]),
    ).toEqual({ '2.6': { value: 2, trend: 'up' } });
    expect(() => cleanRatings({ '2.6': { value: 4 } }, ['2.6'])).toThrow(
      RtkInputError,
    );
  });

  it('has consistent reference data', () => {
    for (const stage of STAGES) {
      const sum = TRAINING_TYPES.reduce(
        (acc, type) => acc + stage.trainingShares[type],
        0,
      );
      expect(sum).toBe(100);
    }
    expect(new Set(PROFILE_CRITERIA.map((c) => c.key)).size).toBe(
      PROFILE_CRITERIA.length,
    );
  });

  it('starter lessons are valid', () => {
    const keys = new Set<string>();
    for (const lesson of STARTER_LESSONS) {
      expect(keys.has(lesson.key)).toBe(false);
      keys.add(lesson.key);
      expect(cleanSections(lesson.sections)).toHaveLength(
        lesson.sections.length,
      );
      expect(cleanVariants(lesson.variants)).toHaveLength(
        lesson.variants.length,
      );
      expect(cleanTags(lesson.moduleTags, 'module')).toEqual(lesson.moduleTags);
      expect(cleanTags(lesson.pressureTags, 'pressure')).toEqual(
        lesson.pressureTags,
      );
      if (lesson.targetScore)
        expect(lesson.targetScore).toBeLessThanOrEqual(
          lesson.targetAttempts ?? 0,
        );
    }
    expect(STARTER_LESSONS.length).toBeGreaterThanOrEqual(20);
  });
});

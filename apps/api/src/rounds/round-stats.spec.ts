import { parseRound, RoundInputError, summarize } from './round-stats';

const TODAY = new Date('2026-12-17T10:00:00Z');

describe('parseRound', () => {
  it('accepts a full 18-hole round', () => {
    const round = parseRound(
      {
        playedOn: '2026-12-15',
        holes: 18,
        score: 78,
        par: 72,
        fairwaysHit: 9,
        fairwaysTotal: 14,
        greensInReg: 10,
        putts: 31,
        puttsOnGir: 18,
        sandAttempts: 3,
        sandSaves: 1,
        upDownAttempts: 8,
        upDownSaves: 4,
        birdies: 2,
        pars: 9,
        bogeys: 5,
        doubleBogeys: 2,
        course: '  GC Hamburg  ',
      },
      TODAY,
    );
    expect(round.score).toBe(78);
    expect(round.course).toBe('GC Hamburg');
    expect(round.kind).toBe('PRACTICE');
    expect(round.playedOn.toISOString()).toBe('2026-12-15T00:00:00.000Z');
  });

  it('fills a typical fairway total when only hits are given', () => {
    expect(
      parseRound(
        { playedOn: '2026-12-15', holes: 9, score: 40, fairwaysHit: 4 },
        TODAY,
      ).fairwaysTotal,
    ).toBe(7);
  });

  it('marks rounds of a tournament as tournament rounds', () => {
    expect(
      parseRound(
        { playedOn: '2026-12-15', score: 80, tournamentId: 't1' },
        TODAY,
      ).kind,
    ).toBe('TOURNAMENT');
  });

  it.each([
    [{ playedOn: '2026-12-15', holes: 12, score: 50 }, '9 or 18'],
    [{ playedOn: '2026-12-15', score: 10 }, 'Score'],
    [{ playedOn: '2027-01-15', score: 80 }, 'future'],
    [{ playedOn: '15.12.2026', score: 80 }, 'YYYY-MM-DD'],
    [{ playedOn: '2026-02-30', score: 80 }, 'does not exist'],
    [{ playedOn: '2026-12-15', score: 80, greensInReg: 19 }, 'Greens In Reg'],
    [
      { playedOn: '2026-12-15', score: 80, sandSaves: 2, sandAttempts: 1 },
      'Sand saves',
    ],
    [{ playedOn: '2026-12-15', score: 80, sandSaves: 2 }, 'attempts'],
    [
      { playedOn: '2026-12-15', score: 80, pars: 10, bogeys: 10 },
      'more than 18',
    ],
    [{ playedOn: '2026-12-15', score: 80, puttsOnGir: 10 }, 'Putts on GIR'],
    [
      {
        playedOn: '2026-12-15',
        score: 80,
        putts: 30,
        greensInReg: 10,
        puttsOnGir: 8,
      },
      'at least one putt',
    ],
    [{ playedOn: '2026-12-15', score: 80, putts: 81 }, 'lower than the putts'],
    [{ playedOn: '2026-12-15', score: 80.5 }, 'whole number'],
  ])('rejects %j', (input, message) => {
    expect(() => parseRound(input, TODAY)).toThrow(RoundInputError);
    expect(() => parseRound(input, TODAY)).toThrow(message);
  });
});

describe('summarize', () => {
  it('pools percentages and scales to 18 holes', () => {
    const summary = summarize([
      {
        holes: 18,
        score: 80,
        par: 72,
        fairwaysHit: 7,
        fairwaysTotal: 14,
        greensInReg: 9,
        putts: 32,
        puttsOnGir: 17,
        sandAttempts: 2,
        sandSaves: 1,
      },
      {
        holes: 9,
        score: 40,
        par: 36,
        fairwaysHit: 4,
        fairwaysTotal: 7,
        greensInReg: 3,
        putts: 16,
      },
      { holes: 18, score: 76, par: 72 },
    ]);
    expect(summary.rounds).toBe(3);
    expect(summary.avgScore18).toBe(78);
    expect(summary.avgScore9).toBe(40);
    expect(summary.bestScore18).toBe(76);
    // (8 + 4 + 4) over 45 holes → per 18
    expect(summary.toParPer18).toBe(6.4);
    expect(summary.fairwayPct).toBe(52); // 11 of 21
    expect(summary.girPct).toBe(44); // 12 of 27
    expect(summary.puttsPer18).toBe(32); // 48 over 27 holes
    expect(summary.puttsPerGir).toBe(1.9); // 17 / 9
    expect(summary.sandSavePct).toBe(50);
    expect(summary.upDownPct).toBeNull();
  });

  it('is empty without rounds', () => {
    const summary = summarize([]);
    expect(summary.rounds).toBe(0);
    expect(summary.avgScore18).toBeNull();
    expect(summary.girPct).toBeNull();
  });

  it('pools up & down by distance and birdie-range putts', () => {
    const summary = summarize([
      {
        holes: 18,
        score: 72,
        par: 72,
        upDownShortAttempts: 4,
        upDownShortSaves: 3,
        birdieRangePutts: 5,
        birdieRangeHoled: 2,
      },
      {
        holes: 18,
        score: 75,
        par: 72,
        upDownMidAttempts: 2,
        upDownMidSaves: 1,
        birdieRangePutts: 5,
        birdieRangeHoled: 3,
      },
    ]);
    expect(summary.upDownShortPct).toBe(75);
    expect(summary.upDownMidPct).toBe(50);
    expect(summary.birdieRangePct).toBe(50);
    expect(() =>
      parseRound(
        { playedOn: '2026-01-02', score: 80, birdieRangeHoled: 2 },
        new Date('2026-02-01'),
      ),
    ).toThrow(RoundInputError);
  });
});

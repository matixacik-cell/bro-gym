import {
  liftSeries,
  mergeSeries,
  strengthDays,
  summarizeWeeks,
} from '@/pages/Us/usStats';

// 2026-12-01 is a Tuesday; its week starts Monday 2026-11-30.
const TODAY = '2026-12-01';

const strength = (entry_date: string) => ({
  entry_date,
  exercise_category: 'Strength',
});

describe('strengthDays', () => {
  it('counts each day once and skips cardio without sets', () => {
    const days = strengthDays([
      strength('2026-11-30'),
      strength('2026-11-30T18:30:00.000Z'),
      { entry_date: '2026-11-29', exercise_category: 'cardio' },
      {
        entry_date: '2026-11-28',
        exercise_category: 'cardio',
        sets: [{ reps: 10 }],
      },
    ]);
    expect([...days].sort()).toEqual(['2026-11-28', '2026-11-30']);
  });
});

describe('summarizeWeeks', () => {
  const week = (monday: string, offsets: number[]) =>
    offsets.map((o) => {
      const d = new Date(`${monday}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() + o);
      return d.toISOString().slice(0, 10);
    });

  it('counts this week from Monday and streaks over full past weeks', () => {
    const days = new Set([
      ...week('2026-11-30', [0, 1]),
      ...week('2026-11-23', [0, 1, 3, 4]),
      ...week('2026-11-16', [0, 1, 2, 3, 4]),
      ...week('2026-11-09', [0, 2, 4]),
      ...week('2026-11-02', [0, 1, 2, 3]),
    ]);
    const summary = summarizeWeeks(days, TODAY);
    expect(summary.weekStart).toBe('2026-11-30');
    expect(summary.thisWeek).toBe(2);
    expect(summary.thisWeekDays).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    // The 3-day week of Nov 9 breaks the run; this week is still in progress.
    expect(summary.streak).toBe(2);
    expect(summary.weeks.at(-1)).toMatchObject({ current: true, days: 2 });
  });

  it('adds the current week once it reaches the target', () => {
    const days = new Set([...week('2026-11-23', [0, 1, 2, 3]), '2026-11-26']);
    const today = '2026-12-04';
    const thisWeek = new Set([...days, ...week('2026-11-30', [0, 1, 2, 3])]);
    expect(summarizeWeeks(days, today).streak).toBe(1);
    expect(summarizeWeeks(thisWeek, today).streak).toBe(2);
  });
});

describe('liftSeries and mergeSeries', () => {
  it('matches names case-insensitively and lines both people up by date', () => {
    const mine = liftSeries(
      {
        'incline dumbbell press': [
          { date: '2026-11-24', maxWeight: 30 },
          { date: '2026-11-17', maxWeight: 28 },
          { date: '2026-11-10', maxWeight: 0 },
        ],
      },
      'Incline Dumbbell Press'
    );
    expect(mine).toEqual([
      { date: '2026-11-17', maxWeight: 28 },
      { date: '2026-11-24', maxWeight: 30 },
    ]);
    expect(liftSeries(undefined, 'Leg Press')).toEqual([]);
    expect(mergeSeries(mine, [{ date: '2026-11-24', maxWeight: 27 }])).toEqual([
      { date: '2026-11-17', me: 28 },
      { date: '2026-11-24', me: 30, partner: 27 },
    ]);
  });
});

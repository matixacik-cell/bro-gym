import { addDays, weekStartOf } from '@workspace/shared';

/** Workout days a week that count as a completed week. */
export const US_WEEKLY_TARGET = 4;
/** Weeks of history the Us page reads (enough for the streak and charts). */
export const US_HISTORY_WEEKS = 26;
/** Weeks drawn in the streak strip, the current one included. */
export const US_STRIP_WEEKS = 8;

/** The lifts charted on the Us page, matched by exercise name. */
export const US_MAIN_LIFTS = [
  'Incline Dumbbell Press',
  'Machine Chest Press',
  'Hack Squat',
  'Leg Press',
  'Romanian Deadlift',
  'Lat Pulldown',
] as const;

const SET_BASED_MODALITIES = new Set([
  'weight_reps',
  'reps_only',
  'bodyweight_reps',
  'weight_duration',
  'weight_distance',
]);

/** The fields of an exercise dashboard entry the Us page reads. */
export interface UsEntry {
  entry_date?: string | null;
  exercise_category?: string | null;
  exercise_modality?: string | null;
  exercise_name?: string | null;
  workout_format?: string | null;
  sets?:
    { reps?: number | string | null; weight?: number | string | null }[] | null;
}

export interface UsProgressPoint {
  date: string;
  maxWeight: number;
}

/** A strength entry: a strength exercise, a set-based one, or sets with reps. */
export function isStrengthEntry(entry: UsEntry): boolean {
  if (entry.exercise_category?.trim().toLowerCase() === 'strength') return true;
  if (
    entry.exercise_modality &&
    SET_BASED_MODALITIES.has(entry.exercise_modality)
  )
    return true;
  return (entry.sets ?? []).some((set) => Number(set.reps ?? 0) > 0);
}

/** Distinct days (YYYY-MM-DD) with at least one strength entry. */
export function strengthDays(entries: readonly UsEntry[]): Set<string> {
  const days = new Set<string>();
  for (const entry of entries) {
    if (!entry.entry_date || !isStrengthEntry(entry)) continue;
    days.add(entry.entry_date.slice(0, 10));
  }
  return days;
}

export interface UsWeek {
  weekStart: string;
  days: number;
  current: boolean;
}

export interface UsSummary {
  /** Monday of the current week. */
  weekStart: string;
  /** Workout days so far this week. */
  thisWeek: number;
  /** Which days of this week (Mon..Sun) had a workout. */
  thisWeekDays: boolean[];
  /**
   * Completed weeks in a row with US_WEEKLY_TARGET or more workout days, up to
   * last week, plus this week once it reaches the target.
   */
  streak: number;
  /** The last US_STRIP_WEEKS weeks, oldest first, the current one last. */
  weeks: UsWeek[];
}

/** Week count, streak and the week strip; weeks start on Monday. */
export function summarizeWeeks(
  days: ReadonlySet<string>,
  today: string,
  historyWeeks: number = US_HISTORY_WEEKS
): UsSummary {
  const weekStart = weekStartOf(today, 1);
  const countWeek = (start: string) => {
    let count = 0;
    for (let i = 0; i < 7; i += 1) {
      const day = addDays(start, i);
      if (day <= today && days.has(day)) count += 1;
    }
    return count;
  };

  const thisWeekDays = Array.from({ length: 7 }, (_, i) =>
    days.has(addDays(weekStart, i))
  );
  const thisWeek = countWeek(weekStart);

  let streak = 0;
  for (let back = 1; back < historyWeeks; back += 1) {
    if (countWeek(addDays(weekStart, -7 * back)) < US_WEEKLY_TARGET) break;
    streak += 1;
  }
  if (thisWeek >= US_WEEKLY_TARGET) streak += 1;

  const weeks: UsWeek[] = [];
  for (let back = US_STRIP_WEEKS - 1; back >= 0; back -= 1) {
    const start = addDays(weekStart, -7 * back);
    weeks.push({
      weekStart: start,
      days: countWeek(start),
      current: back === 0,
    });
  }

  return { weekStart, thisWeek, thisWeekDays, streak, weeks };
}

/** A lift's heaviest set (kg) per session date, from standard-format entries. */
export function liftSeries(
  entries: readonly UsEntry[] | undefined,
  lift: string
): UsProgressPoint[] {
  const name = lift.trim().toLowerCase();
  const best = new Map<string, number>();
  for (const entry of entries ?? []) {
    if (!entry.entry_date) continue;
    if ((entry.workout_format ?? 'standard') !== 'standard') continue;
    if (entry.exercise_name?.trim().toLowerCase() !== name) continue;
    const date = String(entry.entry_date).slice(0, 10);
    for (const set of entry.sets ?? []) {
      const weight = Number(set.weight ?? 0);
      if (!Number.isFinite(weight) || weight <= 0) continue;
      if (weight > (best.get(date) ?? 0)) best.set(date, weight);
    }
  }
  return [...best]
    .map(([date, maxWeight]) => ({ date, maxWeight }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export interface UsChartRow {
  date: string;
  me?: number;
  partner?: number;
}

/** Both people's sessions of one lift on one date axis. */
export function mergeSeries(
  me: readonly UsProgressPoint[],
  partner: readonly UsProgressPoint[]
): UsChartRow[] {
  const rows = new Map<string, UsChartRow>();
  for (const point of me) {
    rows.set(point.date, {
      ...rows.get(point.date),
      date: point.date,
      me: point.maxWeight,
    });
  }
  for (const point of partner) {
    rows.set(point.date, {
      ...rows.get(point.date),
      date: point.date,
      partner: point.maxWeight,
    });
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** First day of the history window the page asks for. */
export function historyStart(today: string): string {
  return addDays(weekStartOf(today, 1), -7 * (US_HISTORY_WEEKS - 1));
}

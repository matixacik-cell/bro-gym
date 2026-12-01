import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Dumbbell, Flame, UserPlus } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { addDays, todayInZone } from '@workspace/shared';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useActiveUser } from '@/contexts/ActiveUserContext';
import { usePreferences } from '@/contexts/PreferencesContext';
import { useExerciseDashboardData } from '@/hooks/Reports/useReports';
import { cn } from '@/lib/utils';
import {
  US_MAIN_LIFTS,
  US_WEEKLY_TARGET,
  historyStart,
  liftSeries,
  mergeSeries,
  strengthDays,
  summarizeWeeks,
  type UsEntry,
  type UsProgressPoint,
  type UsSummary,
} from './usStats';

// bro-gym fork: the two training partners side by side. The partner is
// whoever gave this account "View Reports" family access; their workouts are
// read through the same Reports endpoint and permission check as Reports.

/** The partner's colour: Apple system blue, readable on light and dark. */
const PARTNER_COLOR = '#0a84ff';
const ME_COLOR = 'hsl(var(--foreground))';

const SURFACE =
  'rounded-2xl border border-border/70 bg-card text-card-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-16px_rgba(15,23,42,0.22)] dark:border-white/10 dark:bg-white/[0.03] dark:shadow-[0_1px_0_rgba(255,255,255,0.04)_inset,0_16px_40px_-20px_rgba(0,0,0,0.8)]';

interface Person {
  id: string;
  name: string;
  color: string;
  isMe: boolean;
}

interface PersonWithSeries extends Person {
  series: UsProgressPoint[];
}

function usePersonData(userId: string | undefined, today: string) {
  const query = useExerciseDashboardData(historyStart(today), today, userId);
  return useMemo(() => {
    const data = query.data;
    const entries = (data?.exerciseEntries ?? []) as unknown as UsEntry[];
    const progression = data?.prProgressionData as
      Record<string, UsProgressPoint[]> | undefined;
    return {
      isLoading: query.isLoading,
      isError: query.isError,
      summary: data ? summarizeWeeks(strengthDays(entries), today) : undefined,
      progression,
    };
  }, [query.data, query.isLoading, query.isError, today]);
}

const Initial = ({ person }: { person: Person }) => (
  <span
    aria-hidden
    className={cn(
      'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-semibold shadow-sm',
      person.isMe ? 'bg-foreground text-background' : 'text-white'
    )}
    style={person.isMe ? undefined : { backgroundColor: person.color }}
  >
    {person.name.trim().charAt(0).toUpperCase() || '?'}
  </span>
);

const PersonCard = ({
  person,
  summary,
  isLoading,
  isError,
}: {
  person: Person;
  summary: UsSummary | undefined;
  isLoading: boolean;
  isError: boolean;
}) => {
  const { t } = useTranslation();
  const dayLetters = [
    t('us.days.mon', 'M'),
    t('us.days.tue', 'T'),
    t('us.days.wed', 'W'),
    t('us.days.thu', 'T'),
    t('us.days.fri', 'F'),
    t('us.days.sat', 'S'),
    t('us.days.sun', 'S'),
  ];
  const fill = (on: boolean) =>
    on
      ? person.isMe
        ? { className: 'bg-foreground' }
        : { className: '', style: { backgroundColor: person.color } }
      : { className: 'bg-muted dark:bg-white/10' };

  return (
    <section className={cn(SURFACE, 'p-5 sm:p-6')}>
      <header className="flex items-center gap-3">
        <Initial person={person} />
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold leading-tight">
            {person.name}
          </h2>
          <p className="text-sm text-muted-foreground">
            {person.isMe
              ? t('us.you', 'You')
              : t('us.partner', 'Training partner')}
          </p>
        </div>
      </header>

      {isError ? (
        <p className="mt-6 text-sm text-muted-foreground">
          {t(
            'us.loadError',
            'Workouts could not be loaded. Check that Family Access still allows View Reports.'
          )}
        </p>
      ) : isLoading || !summary ? (
        <div className="mt-6 space-y-3">
          <Skeleton className="h-12 w-32" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : (
        <>
          <div className="mt-6 flex items-end justify-between gap-4">
            <div>
              <p className="flex items-baseline gap-1 tabular-nums">
                <span className="text-5xl font-semibold tracking-tight">
                  {summary.thisWeek}
                </span>
                <span className="text-xl font-medium text-muted-foreground">
                  /{US_WEEKLY_TARGET}
                </span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t('us.workoutsThisWeek', 'workouts this week')}
              </p>
            </div>
            <ol
              className="flex gap-1.5"
              aria-label={t('us.daysTrained', 'Days trained this week')}
            >
              {summary.thisWeekDays.map((on, i) => {
                const f = fill(on);
                return (
                  <li key={i} className="flex flex-col items-center gap-1.5">
                    <span
                      className={cn('h-7 w-2.5 rounded-full', f.className)}
                      style={f.style}
                    />
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {dayLetters[i]}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div
            className="mt-5 grid grid-cols-4 gap-1.5"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={US_WEEKLY_TARGET}
            aria-valuenow={Math.min(summary.thisWeek, US_WEEKLY_TARGET)}
            aria-label={t('us.weeklyGoal', 'Weekly goal')}
          >
            {Array.from({ length: US_WEEKLY_TARGET }, (_, i) => {
              const f = fill(i < summary.thisWeek);
              return (
                <span
                  key={i}
                  className={cn('h-2 rounded-full', f.className)}
                  style={f.style}
                />
              );
            })}
          </div>

          <div className="mt-6 flex items-center justify-between gap-4 border-t border-border/60 pt-5 dark:border-white/10">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-muted dark:bg-white/10">
                <Flame
                  className={cn(
                    'h-4 w-4',
                    summary.streak > 0
                      ? 'text-orange-500'
                      : 'text-muted-foreground'
                  )}
                />
              </span>
              <div>
                <p className="text-sm font-semibold tabular-nums">
                  {summary.streak === 1
                    ? t('us.streakOne', '1 week streak')
                    : t('us.streakMany', '{{count}} week streak', {
                        count: summary.streak,
                      })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('us.streakRule', 'Weeks with {{target}}+ workouts', {
                    target: US_WEEKLY_TARGET,
                  })}
                </p>
              </div>
            </div>
            <ol
              className="flex items-end gap-1"
              aria-label={t('us.lastWeeks', 'Last 8 weeks')}
            >
              {summary.weeks.map((week) => {
                const done = week.days >= US_WEEKLY_TARGET;
                const height = `${Math.max(
                  18,
                  (Math.min(week.days, US_WEEKLY_TARGET) / US_WEEKLY_TARGET) *
                    100
                )}%`;
                return (
                  <li
                    key={week.weekStart}
                    title={t('us.weekTitle', 'Week of {{date}}: {{days}}', {
                      date: week.weekStart,
                      days: week.days,
                    })}
                    className={cn(
                      'relative h-8 w-2.5 overflow-hidden rounded-full bg-muted dark:bg-white/10',
                      week.current &&
                        'outline-dashed outline-1 outline-offset-1 outline-muted-foreground/50'
                    )}
                  >
                    {week.days > 0 && (
                      <span
                        className={cn(
                          'absolute inset-x-0 bottom-0 rounded-full',
                          person.isMe && 'bg-foreground',
                          !done && 'opacity-40'
                        )}
                        style={{
                          height,
                          backgroundColor: person.isMe
                            ? undefined
                            : person.color,
                        }}
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </>
      )}
    </section>
  );
};

const shortDate = (day: string, locale: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString(locale, {
    month: 'short',
    day: 'numeric',
  });

const LiftCard = ({
  lift,
  me,
  partner,
  unit,
  toUnit,
}: {
  lift: string;
  me: PersonWithSeries;
  partner: PersonWithSeries | null;
  unit: string;
  toUnit: (kg: number) => number;
}) => {
  const { t, i18n } = useTranslation();
  const rows = useMemo(() => {
    const merged = mergeSeries(me.series, partner ? partner.series : []).map(
      (row) => ({
        date: row.date,
        me: row.me != null ? toUnit(row.me) : undefined,
        partner: row.partner != null ? toUnit(row.partner) : undefined,
      })
    );
    return merged;
  }, [me.series, partner, toUnit]);

  const latest = (key: 'me' | 'partner') =>
    [...rows].reverse().find((row) => row[key] != null)?.[key];
  const meLatest = latest('me');
  const partnerLatest = latest('partner');
  const name = lift;
  // Round axis ends to a step that suits the load, so ticks read cleanly.
  const yDomain = useMemo(() => {
    const values = rows.flatMap((row) =>
      [row.me, row.partner].filter((v): v is number => v != null)
    );
    if (values.length === 0) return [0, 10];
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const step = hi >= 100 ? 10 : 5;
    return [
      Math.max(0, Math.floor((lo - step / 2) / step) * step),
      Math.ceil((hi + step / 2) / step) * step,
    ];
  }, [rows]);

  return (
    <article
      className={cn(
        SURFACE,
        'group p-5 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgba(15,23,42,0.05),0_18px_40px_-16px_rgba(15,23,42,0.3)]'
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold leading-snug">{name}</h3>
        <dl className="flex shrink-0 gap-3 text-right tabular-nums">
          {[
            { person: me, value: meLatest },
            ...(partner ? [{ person: partner, value: partnerLatest }] : []),
          ].map(({ person, value }) => (
            <div key={person.id}>
              <dt className="sr-only">{person.name}</dt>
              <dd className="flex items-center gap-1.5 text-sm font-semibold">
                <span
                  aria-hidden
                  className={cn(
                    'h-2 w-2 rounded-full',
                    person.isMe && 'bg-foreground'
                  )}
                  style={
                    person.isMe ? undefined : { backgroundColor: person.color }
                  }
                />
                {value != null ? `${value}` : '–'}
                <span className="text-xs font-normal text-muted-foreground">
                  {unit}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </header>

      {rows.length === 0 ? (
        <div className="mt-4 flex h-36 items-center justify-center rounded-xl bg-muted/50 text-sm text-muted-foreground dark:bg-white/[0.04]">
          {t('us.noSessions', 'No sessions logged yet')}
        </div>
      ) : (
        <div className="mt-3 h-36">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={rows}
              margin={{ top: 8, right: 6, bottom: 0, left: -18 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="hsl(var(--border))"
                strokeDasharray="3 4"
              />
              <XAxis
                dataKey="date"
                tickFormatter={(day: string) => shortDate(day, i18n.language)}
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                tickLine={false}
                axisLine={false}
                minTickGap={28}
              />
              <YAxis
                domain={yDomain}
                tickCount={4}
                tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                width={44}
              />
              <Tooltip
                cursor={{ stroke: 'hsl(var(--border))' }}
                contentStyle={{
                  background: 'hsl(var(--popover))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: 12,
                  fontSize: 12,
                  color: 'hsl(var(--popover-foreground))',
                }}
                labelFormatter={(day) => shortDate(String(day), i18n.language)}
                formatter={(value, key) => [
                  `${value} ${unit}`,
                  key === 'me' ? me.name : (partner?.name ?? ''),
                ]}
              />
              <Line
                type="monotone"
                dataKey="me"
                stroke={ME_COLOR}
                strokeWidth={2.25}
                dot={{ r: 2.5, strokeWidth: 0, fill: ME_COLOR }}
                activeDot={{ r: 4 }}
                connectNulls
                isAnimationActive={false}
              />
              {partner && (
                <Line
                  type="monotone"
                  dataKey="partner"
                  stroke={PARTNER_COLOR}
                  strokeWidth={2.25}
                  dot={{ r: 2.5, strokeWidth: 0, fill: PARTNER_COLOR }}
                  activeDot={{ r: 4 }}
                  connectNulls
                  isAnimationActive={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </article>
  );
};

const Us = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { accessibleUsers, isActingOnBehalf } = useActiveUser();
  const { timezone, weightUnit, convertWeight } = usePreferences();
  const today = todayInZone(timezone);

  // The partner is whoever shared their reports with this account.
  const partnerAccess = accessibleUsers.find(
    (u) =>
      u.user_id !== user?.id &&
      (u.permissions.reports || u.permissions.can_view_reports)
  );

  const mine = usePersonData(isActingOnBehalf ? undefined : user?.id, today);
  const theirs = usePersonData(
    isActingOnBehalf ? undefined : partnerAccess?.user_id,
    today
  );

  const toUnit = useMemo(
    () => (kg: number) =>
      Math.round(convertWeight(kg, 'kg', weightUnit) * 10) / 10,
    [convertWeight, weightUnit]
  );

  if (!user) return null;

  if (isActingOnBehalf) {
    return (
      <div className={cn(SURFACE, 'mx-auto max-w-xl p-6 text-center')}>
        <p className="text-sm text-muted-foreground">
          {t(
            'us.ownProfileOnly',
            'Us shows your own training. Switch back to your profile to see it.'
          )}
        </p>
      </div>
    );
  }

  const me: PersonWithSeries = {
    id: user.id,
    name: user.fullName || user.email || t('us.you', 'You'),
    color: ME_COLOR,
    isMe: true,
    series: [],
  };
  const partner: PersonWithSeries | null = partnerAccess
    ? {
        id: partnerAccess.user_id,
        name:
          partnerAccess.full_name ||
          partnerAccess.email ||
          t('us.partner', 'Training partner'),
        color: PARTNER_COLOR,
        isMe: false,
        series: [],
      }
    : null;

  const weekEnd = addDays(mine.summary?.weekStart ?? today, 6);
  const weekLabel = mine.summary
    ? `${shortDate(mine.summary.weekStart, i18n.language)} – ${shortDate(weekEnd, i18n.language)}`
    : '';

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-6">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {t('us.title', 'Us')}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {weekLabel
              ? t(
                  'us.subtitle',
                  'This week, {{range}}. Goal: {{target}} workouts each.',
                  {
                    range: weekLabel,
                    target: US_WEEKLY_TARGET,
                  }
                )
              : t(
                  'us.subtitleShort',
                  'Goal: {{target}} workouts a week each.',
                  {
                    target: US_WEEKLY_TARGET,
                  }
                )}
          </p>
        </div>
        <Button
          size="lg"
          className="h-10 shrink-0 gap-2 rounded-full px-4 sm:h-11 sm:px-6 shadow-[0_1px_2px_rgba(0,0,0,0.12),0_8px_20px_-8px_rgba(0,0,0,0.45)] transition-transform hover:-translate-y-px active:translate-y-0 active:scale-[0.98]"
          onClick={() => navigate('/')}
        >
          <Dumbbell className="h-4 w-4" />
          {t('us.logWorkout', 'Log a workout')}
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
        <PersonCard
          person={me}
          summary={mine.summary}
          isLoading={mine.isLoading}
          isError={mine.isError}
        />
        {partner ? (
          <PersonCard
            person={partner}
            summary={theirs.summary}
            isLoading={theirs.isLoading}
            isError={theirs.isError}
          />
        ) : (
          <section
            className={cn(
              SURFACE,
              'flex flex-col justify-center gap-3 p-6 text-sm'
            )}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-muted dark:bg-white/10">
              <UserPlus className="h-5 w-5 text-muted-foreground" />
            </span>
            <h2 className="text-base font-semibold">
              {t('us.noPartnerTitle', 'Add your training partner')}
            </h2>
            <p className="text-muted-foreground">
              {t(
                'us.noPartnerBody',
                'Ask them to open Settings, Family Access, add your email and tick View Reports. Their workouts show here once they do.'
              )}
            </p>
          </section>
        )}
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              {t('us.mainLifts', 'Main lifts')}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t('us.mainLiftsHint', 'Heaviest set each session, in {{unit}}', {
                unit: weightUnit,
              })}
            </p>
          </div>
          <ul className="flex flex-wrap gap-2 text-sm">
            {[me, ...(partner ? [partner] : [])].map((person) => (
              <li
                key={person.id}
                className="flex items-center gap-2 rounded-full border border-border/70 bg-card px-3 py-1 shadow-sm dark:border-white/10 dark:bg-white/[0.04]"
              >
                <span
                  aria-hidden
                  className={cn(
                    'h-2.5 w-2.5 rounded-full',
                    person.isMe && 'bg-foreground'
                  )}
                  style={
                    person.isMe ? undefined : { backgroundColor: person.color }
                  }
                />
                {person.name}
              </li>
            ))}
          </ul>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {US_MAIN_LIFTS.map((lift) => (
            <LiftCard
              key={lift}
              lift={lift}
              me={{ ...me, series: liftSeries(mine.progression, lift) }}
              partner={
                partner
                  ? { ...partner, series: liftSeries(theirs.progression, lift) }
                  : null
              }
              unit={weightUnit}
              toUnit={toUnit}
            />
          ))}
        </div>
      </section>
    </div>
  );
};

export default Us;

export type BusinessDate = string;
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
const dayMillis = 86_400_000;

export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function isMonth(value: string): boolean {
  // Keep the maximum guard horizon in the four-digit date representation.
  return /^\d{4}-\d{2}$/.test(value) && value >= "0002-01" &&
    value <= "9998-12" && isDate(value + "-01");
}

function utc(date: BusinessDate): number {
  return Date.parse(date + "T00:00:00Z");
}

export function addDays(date: BusinessDate, days: number): BusinessDate {
  return new Date(utc(date) + days * dayMillis).toISOString().slice(0, 10);
}

export function weekday(date: BusinessDate): Weekday {
  return (new Date(utc(date)).getUTCDay() || 7) as Weekday;
}

export function monday(date: BusinessDate): BusinessDate {
  return addDays(date, 1 - weekday(date));
}

export function daysBetween(start: BusinessDate, endExclusive: BusinessDate): BusinessDate[] {
  const count = Math.max(0, (utc(endExclusive) - utc(start)) / dayMillis);
  return Array.from({ length: count }, (_, index) => addDays(start, index));
}

export function monthDates(month: string) {
  const start = month + "-01";
  const end = addDays(start, 32).slice(0, 7) + "-01";
  return { start, end, dates: daysBetween(start, end) };
}

export function horizon(month: string, maxStreak: number) {
  const target = monthDates(month);
  const firstWeek = monday(target.start);
  const lastWeek = monday(addDays(target.end, -1));
  const start = [firstWeek, addDays(target.start, -maxStreak)].sort()[0];
  const end = [addDays(lastWeek, 7), addDays(target.end, maxStreak)].sort()[1];
  const weeks: BusinessDate[] = [];
  for (let week = firstWeek; week <= lastWeek; week = addDays(week, 7)) weeks.push(week);
  return { ...target, guardStart: start, guardEnd: end, allDates: daysBetween(start, end), weeks };
}

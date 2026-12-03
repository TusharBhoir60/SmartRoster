import { weekday } from "./dates";
import type { BusinessDate } from "./dates";
import type { Brand, BrandProcess, Configuration, CoverageOverrideKey, Demand } from "./types";
import { groupBy, keyOf } from "./conflicts";

export function activeOn(date: BusinessDate, range: { validFrom: string; validTo?: string | null }): boolean {
  return range.validFrom <= date && (!range.validTo || date < range.validTo);
}

export function calendarIndex(config: Configuration) {
  return {
    brands: new Map(config.brands.map(brand => [brand.id, brand])),
    processes: new Map(config.processes.map(process => [process.id, process])),
    rules: groupBy(config.rules, rule => rule.brandProcessId),
    overrides: new Map(config.overrides.map(rule => [overrideKey(rule), rule])),
    holidays: new Set(config.holidays.map(holiday => holiday.date)),
  };
}

export function overrideKey(rule: CoverageOverrideKey): string {
  return keyOf(rule.brandId, rule.brandProcessId ?? null, rule.date);
}

export function resolveCalendar(
  index: ReturnType<typeof calendarIndex>,
  brand: Brand,
  date: BusinessDate,
  responsibility?: BrandProcess,
) {
  const day = weekday(date);
  const rule = responsibility && index.rules.get(responsibility.id)?.find(item => activeOn(date, item));
  const mode = rule?.mode ?? brand.mode;
  const openWeekdays = rule?.openWeekdays ?? brand.openWeekdays;
  // A process minimum replaces the brand minimum as a field. Weekday minima
  // inherit per weekday unless overridden by the process.
  const minimums = { ...brand.weekdayMinimums, ...rule?.weekdayMinimums };
  const recurringMinimum = minimums[day] ?? rule?.minimum ?? brand.minimum;
  const holiday = index.holidays.has(date);
  const recurringOpen = (mode === "ALL_DAYS" || !holiday) &&
    (mode !== "EXCEPT_SUNDAYS_HOLIDAYS" || day !== 7) &&
    (!openWeekdays || openWeekdays.includes(day));
  const brandDate = index.overrides.get(keyOf(brand.id, null, date));
  const processDate = responsibility && index.overrides.get(keyOf(brand.id, responsibility.id, date));
  const isOpen = processDate?.isOpen ?? brandDate?.isOpen ?? recurringOpen;
  const explicitMinimum = processDate?.minimum ?? brandDate?.minimum;
  return {
    isOpen,
    required: isOpen ? (explicitMinimum ?? recurringMinimum) : 0,
    closedPositiveOverride: !isOpen && (explicitMinimum ?? 0) > 0,
  };
}

export function resolveDemand(index: ReturnType<typeof calendarIndex>, responsibility: BrandProcess, date: BusinessDate): Demand | undefined {
  const brand = index.brands.get(responsibility.brandId);
  if (!brand || !activeOn(date, brand) || !activeOn(date, responsibility) ||
      index.processes.get(responsibility.processId)?.active === false) return undefined;
  const calendar = resolveCalendar(index, brand, date, responsibility);
  return {
    date, brandId: brand.id, processId: responsibility.processId, brandProcessId: responsibility.id,
    isOpen: calendar.isOpen, required: calendar.required,
  };
}

import type { PlanningInput, RosterPlan } from "../../src/engine";

export interface OracleCoverageRow {
  date: string;
  brandId: string;
  processId: string;
  brandProcessId: string;
  isOpen: boolean;
  required: number;
  validEmployees: string[];
  actual: number;
  deficit: number;
}

export interface OracleResult {
  monthDates: string[];
  operatingDaysByResponsibility: Map<string, number>;
  coverage: OracleCoverageRow[];
  metrics: {
    requiredHeadcount: number;
    fulfilledHeadcount: number;
    missingHeadcount: number;
    requiredProcessDays: number;
    fullyCoveredProcessDays: number;
    uncoveredProcessDays: number;
  };
  violations: string[];
  isValid: boolean;
}

function parseUtcDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcDate(dt: Date): string {
  return dt.toISOString().slice(0, 10);
}

export function oracleAddDays(iso: string, delta: number): string {
  const dt = parseUtcDate(iso);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return formatUtcDate(dt);
}

// ISO weekday: 1 = Monday .. 7 = Sunday
export function oracleWeekday(iso: string): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  const day = parseUtcDate(iso).getUTCDay();
  return (day === 0 ? 7 : day) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

export function oracleMonthDates(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const res: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    res.push(`${month}-${String(d).padStart(2, "0")}`);
  }
  return res;
}

function oracleActive(date: string, from: string, to?: string | null): boolean {
  return from <= date && (!to || date < to);
}

function oracleMonday(iso: string): string {
  return oracleAddDays(iso, -(oracleWeekday(iso) - 1));
}

function oracleHorizon(month: string, maxStreak: number) {
  const dates = oracleMonthDates(month);
  const start = dates[0];
  const end = oracleAddDays(dates.at(-1)!, 1);
  const firstWeek = oracleMonday(start);
  const lastWeekEnd = oracleAddDays(oracleMonday(dates.at(-1)!), 7);
  const guardStart = [firstWeek, oracleAddDays(start, -maxStreak)].sort()[0];
  const guardEnd = [lastWeekEnd, oracleAddDays(end, maxStreak)].sort().at(-1)!;
  const allDates: string[] = [];
  for (let d = guardStart; d < guardEnd; d = oracleAddDays(d, 1)) allDates.push(d);
  return { start, end, guardStart, guardEnd, allDates };
}

export function verifyPlanIndependently(input: PlanningInput, plan: RosterPlan): OracleResult {
  const violations: string[] = [];
  const monthDates = oracleMonthDates(input.month);
  const monthSet = new Set(monthDates);
  const holidaySet = new Set(input.holidays.map(h => h.date));
  const brandMap = new Map(input.brands.map(b => [b.id, b]));
  const processMap = new Map(input.processes.map(p => [p.id, p]));
  const empMap = new Map(input.employees.map(e => [e.id, e]));
  const maxStreak = Math.max(1, ...input.employees.map(e => e.maxConsecutiveWorkDays));
  const window = oracleHorizon(input.month, maxStreak);
  const allDateSet = new Set(window.allDates);

  const incompatibleSet = new Set(
    input.incompatibleGroups.map(([a, b]) => (a < b ? `${a}\0${b}` : `${b}\0${a}`)),
  );

  // 1. Entry uniqueness and employment scope
  const entryMap = new Map<string, RosterPlan["entries"][number]>();
  for (const entry of plan.entries) {
    if (!monthSet.has(entry.date)) {
      violations.push(`ENTRY_OUT_OF_MONTH:${entry.employeeId}:${entry.date}`);
      continue;
    }
    const emp = empMap.get(entry.employeeId);
    if (!emp || !oracleActive(entry.date, emp.employmentFrom, emp.employmentTo)) {
      violations.push(`ENTRY_OUT_OF_EMPLOYMENT:${entry.employeeId}:${entry.date}`);
      continue;
    }
    const key = `${entry.employeeId}|${entry.date}`;
    if (entryMap.has(key)) {
      violations.push(`DUPLICATE_ENTRY:${key}`);
    }
    entryMap.set(key, entry);
  }

  for (const date of monthDates) {
    for (const emp of input.employees) {
      if (oracleActive(date, emp.employmentFrom, emp.employmentTo)) {
        const key = `${emp.id}|${date}`;
        if (!entryMap.has(key)) {
          violations.push(`MISSING_ENTRY:${key}`);
        }
      }
    }
  }

  // 2. Guard status consistency against authoritative boundary context
  const inputAuthoritativeGuards = new Map<string, PlanningInput["guards"][number]>();
  for (const g of input.guards) {
    if (g.source !== "PROVISIONAL") {
      inputAuthoritativeGuards.set(`${g.employeeId}|${g.date}`, g);
    }
  }

  const guardMap = new Map<string, RosterPlan["guards"][number]>();
  for (const g of plan.guards) {
    const key = `${g.employeeId}|${g.date}`;
    const emp = empMap.get(g.employeeId);
    if (monthSet.has(g.date) || !allDateSet.has(g.date) || !emp || !oracleActive(g.date, emp.employmentFrom, emp.employmentTo)) {
      violations.push(`GUARD_OUT_OF_SCOPE:${key}`);
      continue;
    }
    if (guardMap.has(key)) {
      violations.push(`DUPLICATE_GUARD:${key}`);
      continue;
    }
    const known = inputAuthoritativeGuards.get(key);
    if (g.source !== "PROVISIONAL" && !known) {
      violations.push(`GUARD_UNVERIFIED_SOURCE:${key}:${g.source}`);
    }
    if (known && (known.plannedStatus !== g.plannedStatus || known.source !== g.source)) {
      violations.push(`GUARD_AUTHORITATIVE_MISMATCH:${key}`);
    }
    if (emp.fixedOffWeekdays.includes(oracleWeekday(g.date)) && g.plannedStatus !== "WEEKLY_OFF") {
      violations.push(`GUARD_FIXED_OFF_MISSED:${key}`);
    }
    guardMap.set(key, g);
  }
  for (const [key, known] of inputAuthoritativeGuards) {
    if (!guardMap.has(key)) {
      violations.push(`GUARD_AUTHORITATIVE_MISSING:${key}:${known.source}`);
    }
  }

  const getStatus = (empId: string, date: string): string | undefined => {
    if (monthSet.has(date)) return entryMap.get(`${empId}|${date}`)?.plannedStatus;
    const g = guardMap.get(`${empId}|${date}`);
    if (date < window.start && !inputAuthoritativeGuards.has(`${empId}|${date}`)) return undefined;
    return g?.plannedStatus;
  };

  const getExclusions = (empId: string, date: string): string[] => {
    const emp = empMap.get(empId);
    if (!emp) return [];
    const out = input.availability
      .filter(ev => ev.active && ev.employeeId === empId && ev.startDate <= date && date < ev.endDateExclusive)
      .map(ev => ev.type);
    if (emp.holidaysOff && holidaySet.has(date)) out.push("EMPLOYEE_HOLIDAY");
    return [...new Set(out)].sort();
  };

  const isEffectivelyWorking = (empId: string, date: string): boolean => {
    const emp = empMap.get(empId);
    if (!emp || !oracleActive(date, emp.employmentFrom, emp.employmentTo)) return false;
    return getStatus(empId, date) === "WORKING" && getExclusions(empId, date).length === 0;
  };

  // 3. Weekly offs (including outer guard weeks) & consecutive work streaks (including future boundary extensions)
  const weeks = [...new Set(monthDates.map(oracleMonday))].sort();
  const outerFutureWeeks = [...new Set(window.allDates.filter(d => oracleMonday(d) > weeks.at(-1)!).map(oracleMonday))].sort();

  for (const emp of input.employees) {
    for (const week of weeks) {
      const weekDates: string[] = [];
      for (let i = 0; i < 7; i++) {
        const d = oracleAddDays(week, i);
        if (oracleActive(d, emp.employmentFrom, emp.employmentTo)) weekDates.push(d);
      }
      if (!weekDates.length) continue;
      const fixedInWeek = weekDates.filter(d => emp.fixedOffWeekdays.includes(oracleWeekday(d)));
      const targetOffs = Math.max(fixedInWeek.length, Math.floor((weekDates.length * emp.weeklyOffCount) / 7));
      const statuses = weekDates.map(d => getStatus(emp.id, d));
      if (statuses.some(s => s === undefined)) {
        violations.push(`MISSING_BOUNDARY_WEEK:${emp.id}:${week}`);
      } else {
        const actualOffs = statuses.filter(s => s === "WEEKLY_OFF").length;
        if (actualOffs !== targetOffs) {
          violations.push(`WEEKLY_OFF_COUNT:${emp.id}:${week}:expected=${targetOffs}:actual=${actualOffs}`);
        }
        for (const fd of fixedInWeek) {
          if (getStatus(emp.id, fd) !== "WEEKLY_OFF") {
            violations.push(`FIXED_OFF_MISSED:${emp.id}:${fd}`);
          }
        }
      }
    }

    for (const outerWeek of outerFutureWeeks) {
      const allWeekDates = Array.from({ length: 7 }, (_, i) => oracleAddDays(outerWeek, i));
      const employedInWeek = allWeekDates.filter(d => oracleActive(d, emp.employmentFrom, emp.employmentTo));
      if (!employedInWeek.length) continue;
      const fixedTotal = employedInWeek.filter(d => emp.fixedOffWeekdays.includes(oracleWeekday(d))).length;
      const targetTotal = Math.max(fixedTotal, Math.floor((employedInWeek.length * emp.weeklyOffCount) / 7));
      const fixedOutsideGuard = employedInWeek.filter(d => !allDateSet.has(d) && emp.fixedOffWeekdays.includes(oracleWeekday(d))).length;
      const upper = targetTotal - fixedOutsideGuard;
      const actualGuardOffs = employedInWeek.filter(d => allDateSet.has(d) && getStatus(emp.id, d) === "WEEKLY_OFF").length;
      if (actualGuardOffs > upper) {
        violations.push(`OUTER_GUARD_OFF_OVERFLOW:${emp.id}:${outerWeek}:actual=${actualGuardOffs}:upper=${upper}`);
      }
    }

    // Streak check for ANY window of (L+1) days intersecting monthDates (including windows extending into future guards)
    const L = emp.maxConsecutiveWorkDays;
    for (const endDate of window.allDates) {
      const startDate = oracleAddDays(endDate, -L);
      if (startDate < window.guardStart || endDate < window.start || startDate >= window.end) continue;
      if (!oracleActive(endDate, emp.employmentFrom, emp.employmentTo)) continue;
      let streak = true;
      let hasMissing = false;
      for (let i = 0; i <= L; i++) {
        const d = oracleAddDays(startDate, i);
        if (!oracleActive(d, emp.employmentFrom, emp.employmentTo)) {
          streak = false;
          break;
        }
        const s = getStatus(emp.id, d);
        if (s === undefined) {
          hasMissing = true;
          streak = false;
          break;
        }
        if (s !== "WORKING" || getExclusions(emp.id, d).length > 0) {
          streak = false;
          break;
        }
      }
      if (hasMissing) violations.push(`STREAK_BOUNDARY_MISSING:${emp.id}:${startDate}..${endDate}`);
      if (streak) violations.push(`STREAK_EXCEEDED:${emp.id}:${startDate}..${endDate}:limit=${L}`);
    }
  }

  // 4. Primary release validation
  const releaseSet = new Set<string>();
  for (const rel of plan.releases) {
    const key = `${rel.employeeId}|${rel.date}|${rel.brandProcessId}`;
    if (!monthSet.has(rel.date) || !rel.reason.trim()) {
      violations.push(`INVALID_PRIMARY_RELEASE:${key}`);
      continue;
    }
    if (releaseSet.has(key)) {
      violations.push(`DUPLICATE_PRIMARY_RELEASE:${key}`);
      continue;
    }
    const primaryAlloc = input.allocations.find(
      a =>
        a.employeeId === rel.employeeId &&
        a.brandProcessId === rel.brandProcessId &&
        a.type === "PRIMARY" &&
        oracleActive(rel.date, a.validFrom, a.validTo),
    );
    if (!primaryAlloc) {
      violations.push(`OBSOLETE_OR_INVALID_PRIMARY_RELEASE:${key}`);
      continue;
    }
    releaseSet.add(key);
  }

  // 5. Demand resolution & assignment checking
  const overrideMap = new Map(
    input.overrides.map(o => [`${o.brandId}|${o.brandProcessId ?? ""}|${o.date}`, o]),
  );
  const operatingDaysByResponsibility = new Map<string, number>();
  const demandMap = new Map<string, { brandId: string; processId: string; isOpen: boolean; required: number }>();

  for (const bp of input.brandProcesses) {
    let openCount = 0;
    for (const date of monthDates) {
      const brand = brandMap.get(bp.brandId);
      const proc = processMap.get(bp.processId);
      if (!brand || !oracleActive(date, brand.validFrom, brand.validTo) || !oracleActive(date, bp.validFrom, bp.validTo) || proc?.active === false) {
        continue;
      }
      const rule = input.rules.find(r => r.brandProcessId === bp.id && oracleActive(date, r.validFrom, r.validTo));
      const mode = rule?.mode ?? brand.mode;
      const openWeekdays = rule?.openWeekdays ?? brand.openWeekdays;
      const wdMins = { ...(brand.weekdayMinimums ?? {}), ...(rule?.weekdayMinimums ?? {}) } as Record<string, number>;
      const wd = String(oracleWeekday(date));
      const recMin = wdMins[wd] ?? rule?.minimum ?? brand.minimum;
      const isHol = holidaySet.has(date);
      const recOpen =
        (mode === "ALL_DAYS" || !isHol) &&
        (mode !== "EXCEPT_SUNDAYS_HOLIDAYS" || oracleWeekday(date) !== 7) &&
        (!openWeekdays || openWeekdays.includes(oracleWeekday(date)));
      const bOv = overrideMap.get(`${brand.id}||${date}`);
      const pOv = overrideMap.get(`${brand.id}|${bp.id}|${date}`);
      const isOpen = pOv?.isOpen ?? bOv?.isOpen ?? recOpen;
      const explicitMin = pOv?.minimum ?? bOv?.minimum;
      const required = isOpen ? (explicitMin ?? recMin) : 0;
      if (isOpen) openCount++;
      demandMap.set(`${bp.id}|${date}`, { brandId: brand.id, processId: bp.processId, isOpen, required });
    }
    operatingDaysByResponsibility.set(bp.id, openCount);
  }

  // Valid assignments per responsibility-date
  const validStaff = new Map<string, Set<string>>();

  for (const date of monthDates) {
    for (const emp of input.employees) {
      if (!oracleActive(date, emp.employmentFrom, emp.employmentTo)) continue;
      const entry = entryMap.get(`${emp.id}|${date}`);
      if (!entry) continue;

      const dayExclusions = getExclusions(emp.id, date);
      const working = isEffectivelyWorking(emp.id, date);
      const seenDuties = new Set<string>();
      const validDayAllocs: typeof input.allocations = [];
      let totalCost = 0;

      for (const assign of entry.assignments) {
        if (seenDuties.has(assign.brandProcessId)) {
          violations.push(`DUPLICATE_ASSIGNMENT:${emp.id}:${date}:${assign.brandProcessId}`);
          continue;
        }
        seenDuties.add(assign.brandProcessId);
        const alloc = input.allocations.find(
          a =>
            a.id === assign.allocationId &&
            a.employeeId === emp.id &&
            a.brandProcessId === assign.brandProcessId &&
            oracleActive(date, a.validFrom, a.validTo),
        );
        if (!alloc || alloc.type !== assign.source || alloc.cost !== assign.cost) {
          violations.push(`UNAUTHORIZED_OR_MISMATCHED:${emp.id}:${date}:${assign.brandProcessId}`);
          continue;
        }
        const dem = demandMap.get(`${assign.brandProcessId}|${date}`);
        if (!dem?.isOpen) {
          violations.push(`CLOSED_PROCESS_ASSIGNMENT:${emp.id}:${date}:${assign.brandProcessId}`);
          continue;
        }
        if (!working) {
          violations.push(`UNAVAILABLE_OR_OFF_ASSIGNMENT:${emp.id}:${date}:${assign.brandProcessId}:${dayExclusions.join(",") || entry.plannedStatus}`);
          continue;
        }
        totalCost += alloc.cost;
        validDayAllocs.push(alloc);
      }

      if (totalCost > emp.dailyCapacity) {
        violations.push(`CAPACITY_OVERLOAD:${emp.id}:${date}:${totalCost}>${emp.dailyCapacity}`);
        continue;
      }

      let hasShiftConflict = false;
      for (let i = 0; i < validDayAllocs.length; i++) {
        for (let j = i + 1; j < validDayAllocs.length; j++) {
          const a = validDayAllocs[i];
          const b = validDayAllocs[j];
          const timeOverlap =
            a.exclusiveStartMinute != null &&
            b.exclusiveStartMinute != null &&
            a.exclusiveEndMinute != null &&
            b.exclusiveEndMinute != null &&
            a.exclusiveStartMinute < b.exclusiveEndMinute &&
            b.exclusiveStartMinute < a.exclusiveEndMinute;
          const ga = a.incompatibilityGroup;
          const gb = b.incompatibilityGroup;
          const groupPair = ga && gb ? (ga < gb ? `${ga}\0${gb}` : `${gb}\0${ga}`) : "";
          if (timeOverlap || (groupPair && incompatibleSet.has(groupPair))) {
            hasShiftConflict = true;
            violations.push(`SHIFT_OR_GROUP_CONFLICT:${emp.id}:${date}:${a.brandProcessId}&${b.brandProcessId}`);
          }
        }
      }
      if (hasShiftConflict) continue;

      for (const alloc of validDayAllocs) {
        const key = `${alloc.brandProcessId}|${date}`;
        const set = validStaff.get(key) ?? new Set<string>();
        set.add(emp.id);
        validStaff.set(key, set);
      }

      // Check primary duties present when working
      if (working) {
        for (const alloc of input.allocations) {
          if (alloc.employeeId !== emp.id || alloc.type !== "PRIMARY" || !oracleActive(date, alloc.validFrom, alloc.validTo)) continue;
          const dem = demandMap.get(`${alloc.brandProcessId}|${date}`);
          if (!dem?.isOpen) continue;
          if (releaseSet.has(`${emp.id}|${date}|${alloc.brandProcessId}`)) continue;
          if (!validDayAllocs.some(v => v.brandProcessId === alloc.brandProcessId)) {
            violations.push(`PRIMARY_MISSING:${emp.id}:${date}:${alloc.brandProcessId}`);
          }
        }
      }
    }
  }

  // 6. Coverage aggregation
  const coverage: OracleCoverageRow[] = [];
  let requiredHeadcount = 0;
  let fulfilledHeadcount = 0;
  let missingHeadcount = 0;
  let requiredProcessDays = 0;
  let fullyCoveredProcessDays = 0;
  let uncoveredProcessDays = 0;

  for (const [key, dem] of demandMap) {
    const [brandProcessId, date] = key.split("|");
    const employees = [...(validStaff.get(key) ?? [])].sort();
    const actual = employees.length;
    const deficit = Math.max(0, dem.required - actual);
    coverage.push({
      date,
      brandId: dem.brandId,
      processId: dem.processId,
      brandProcessId,
      isOpen: dem.isOpen,
      required: dem.required,
      validEmployees: employees,
      actual,
      deficit,
    });
    if (dem.required > 0) {
      requiredProcessDays++;
      requiredHeadcount += dem.required;
      fulfilledHeadcount += Math.min(actual, dem.required);
      missingHeadcount += deficit;
      if (deficit === 0) fullyCoveredProcessDays++;
      else {
        uncoveredProcessDays++;
        violations.push(`COVERAGE_GAP:${brandProcessId}:${date}:req=${dem.required}:act=${actual}`);
      }
    }
  }

  return {
    monthDates,
    operatingDaysByResponsibility,
    coverage,
    metrics: {
      requiredHeadcount,
      fulfilledHeadcount,
      missingHeadcount,
      requiredProcessDays,
      fullyCoveredProcessDays,
      uncoveredProcessDays,
    },
    violations,
    isValid: violations.length === 0,
  };
}

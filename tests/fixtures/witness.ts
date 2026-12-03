import { createDemoInput } from "../../src/demo/seed";
import { addDays, horizon, weekday } from "../../src/engine/dates";
import type { RosterPlan } from "../../src/engine";

// Construct the witness by its documented shift patterns and authorization
// table, without calling the engine's calendar, planner, or eligibility code.
export function constructWitness(): RosterPlan {
  const input = createDemoInput();
  const window = horizon(input.month, 6);
  const plan: RosterPlan = { month: input.month, guards: [], entries: [], releases: [] };
  function isOpen(responsibility: string, date: string): boolean {
    if (responsibility === "B23-NDR" && date === "2026-12-09") return false;
    const number = Number(responsibility.slice(1, 3));
    const allDays = (number <= 20 && number % 2 === 1) || responsibility === "B22-CS" || responsibility === "B24-CS";
    if (allDays) return true;
    return date !== "2026-12-25" && (number === 4 || weekday(date) !== 7);
  }
  function pattern(id: string, date: string): string[] {
    const number = Number(id.slice(1));
    if (number <= 20) {
      const paired = (i: number) => "B" + String(i).padStart(2, "0");
      if (number % 2 === 0 && weekday(date) === 7) return [paired(number - 1) + "-CS", paired(number - 1) + "-NDR"];
      if (number % 2 === 1 && weekday(date) === (number === 5 ? 4 : 3)) return [paired(number + 1) + "-CS"];
    }
    if (id === "E22" && date === "2026-12-15") return ["B21-CS"];
    if (id === "E28" && weekday(date) === 1) return ["B24-ACC"];
    return [];
  }
  for (const date of window.allDates) {
    for (const employee of input.employees) {
      const employeeId = employee.id;
      const off = employee.fixedOffWeekdays.includes(weekday(date));
      const plannedStatus = off ? "WEEKLY_OFF" : "WORKING";
      if (date < window.start || date >= window.end) {
        plan.guards.push({ date, employeeId, plannedStatus, source: date < window.start ? "KNOWN" : "PROVISIONAL" });
        continue;
      }
      const excluded = [
        ["E25", "2026-12-09"], ["E25", "2026-12-25"], ["E26", "2026-12-25"],
      ].some(([id, start]) => id === employeeId && date >= start && date < addDays(start, 1));
      const temporary = pattern(employeeId, date);
      const assignments = off || excluded ? [] : input.allocations
        .filter(item => item.employeeId === employeeId && isOpen(item.brandProcessId, date) &&
          (item.type === "PRIMARY" || temporary.includes(item.brandProcessId)))
        .map(item => ({ brandProcessId: item.brandProcessId, allocationId: item.id, source: item.type, cost: item.cost }));
      plan.entries.push({ date, employeeId, plannedStatus, assignments });
    }
  }
  return plan;
}

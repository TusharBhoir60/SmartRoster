import { horizon, weekday } from "../engine/dates";
import type { Weekday } from "../engine/dates";
import type { Allocation, Brand, Employee, PlanningInput } from "../engine/types";

const start = "2026-11-25";
const employeeId = (index: number) => "E" + String(index).padStart(2, "0");
const brandId = (index: number) => "B" + String(index).padStart(2, "0");
const brandNames = [
  "Juniper Parcel", "Cedar Loom", "Harbor Grain", "Meadow Post", "Copper Kite",
  "Mango Atelier", "Slate Pantry", "Lotus Basket", "Willow Thread", "Pine Compass",
  "Coral Counter", "Sage Supply", "Pearl Canvas", "Amber Grove", "Iris Letter",
  "Banyan House", "Indigo Cart", "Maple Ribbon", "Fern Market", "Dune & Docket",
  "Olive & Oak", "Pebble Studio", "Basil Avenue", "Cloudberry Goods", "Tide & Timber",
];
const names = [
  "Aarav Rao", "Diya Shah", "Ishaan Mehta", "Mira Iyer", "Kabir Das", "Nisha Sethi", "Arjun Sen", "Tara Kapoor",
  "Rohan Pillai", "Anaya Bhat", "Dev Menon", "Leela Jain", "Vihaan Patil", "Riya Sood", "Neil Bose", "Sara Verma",
  "Kunal Saha", "Asha Naik", "Reyansh Lal", "Ira Desai", "Om Khanna", "Veda Reddy", "Aditya Roy", "Avni Seth",
  "Zoya Joshi", "Anil Nair", "Samar Malik", "Kavya Gupta", "Ravi Bal", "Naina Singh", "Veer Kumar", "Myra Soni",
];
const podNames = ["North", "East", "South", "West"];
const standardMode = "EXCEPT_SUNDAYS_HOLIDAYS";

function offWeekday(index: number): Weekday {
  if (index <= 20) return index % 2 ? 7 : index === 6 ? 4 : 3;
  if (index === 27) return 1;
  if (index === 24 || index === 28) return 3;
  return 7;
}

export function createDemoInput(flexibleOffs = false): PlanningInput {
  const employees: Employee[] = names.map((name, position) => {
    const index = position + 1;
    const off = offWeekday(index);
    const flexible = flexibleOffs && index >= 27 && index <= 29;
    return { id: employeeId(index), name, podId: "P" + (Math.floor(position / 8) + 1), employmentFrom: start,
      dailyCapacity: 100, weeklyOffCount: 1, fixedOffWeekdays: flexible ? [] : [off],
      preferredOffWeekdays: flexible ? [off] : [], maxConsecutiveWorkDays: 6, holidaysOff: false };
  });
  const input: PlanningInput = {
    month: "2026-12", asOfDate: "2026-12-01", revision: 0,
    employees,
    pods: podNames.map((name, index) => ({ id: "P" + (index + 1), name, leadEmployeeId: employeeId(8 * index + 1) })),
    brands: brandNames.map((name, position) => {
      const index = position + 1;
      const mode = index <= 20 && index % 2 ? "ALL_DAYS" : index === 4 ? "EXCEPT_HOLIDAYS" : standardMode;
      return { id: brandId(index), name, mode, minimum: 1, validFrom: start };
    }),
    processes: [
      { id: "CS", name: "Customer support" }, { id: "ACC", name: "Accounts" },
      { id: "RETENTION", name: "Retention" }, { id: "NDR", name: "Non-delivery reports" },
    ],
    brandProcesses: [], rules: [], overrides: [
      { brandId: "B21", brandProcessId: "B21-CS", date: "2026-12-15", minimum: 2 },
      { brandId: "B23", brandProcessId: "B23-NDR", date: "2026-12-09", isOpen: false },
    ],
    holidays: [{ date: "2026-12-25", label: "December demo holiday" }, { date: "2027-01-01", label: "New Year demo holiday" }],
    availability: [
      { id: "leave-e25", employeeId: "E25", startDate: "2026-12-09", endDateExclusive: "2026-12-10", type: "LEAVE", active: true },
      { id: "holiday-e25", employeeId: "E25", startDate: "2026-12-25", endDateExclusive: "2026-12-26", type: "EMPLOYEE_HOLIDAY", active: true },
      { id: "comp-e26", employeeId: "E26", startDate: "2026-12-25", endDateExclusive: "2026-12-26", type: "COMP_OFF", active: true },
    ],
    allocations: [], incompatibleGroups: [], guards: [],
  };

  function responsibility(brand: number, processId: string, mode?: Brand["mode"], minimum?: number): string {
    const brandProcessId = brandId(brand) + "-" + processId;
    input.brandProcesses.push({ id: brandProcessId, brandId: brandId(brand), processId, validFrom: start });
    if (mode || minimum !== undefined) input.rules.push({
      id: "rule-" + brandProcessId, brandProcessId, validFrom: start, mode, minimum,
    });
    return brandProcessId;
  }

  function assign(employee: number, brandProcessId: string, cost: number, type: Allocation["type"] = "PRIMARY") {
    const id = employeeId(employee);
    input.allocations.push({ id: id + "-" + brandProcessId, employeeId: id, brandProcessId, type, cost, validFrom: start });
  }

  for (let i = 1; i <= 20; i += 2) {
    const cs = responsibility(i, "CS");
    const ndr = responsibility(i, "NDR");
    const pairedCs = responsibility(i + 1, "CS");
    assign(i, cs, 25);
    assign(i, ndr, 15);
    assign(i + 1, cs, 25, "BACKUP");
    assign(i + 1, ndr, 15, "BACKUP");
    assign(i + 1, pairedCs, 50);
    assign(i, pairedCs, 50, "BACKUP");
  }
  assign(5, "B01-CS", 25, "BACKUP");
  assign(5, "B01-NDR", 15, "BACKUP");
  assign(6, "B02-CS", 50, "BACKUP");
  const b21cs = responsibility(21, "CS");
  assign(21, b21cs, 40);
  assign(22, b21cs, 40, "BACKUP");
  assign(22, responsibility(21, "ACC"), 40);
  const b22cs = responsibility(22, "CS", "ALL_DAYS");
  assign(23, b22cs, 40);
  assign(24, b22cs, 40);
  assign(23, responsibility(22, "NDR"), 20);
  assign(25, responsibility(23, "NDR"), 50);
  assign(26, responsibility(23, "ACC"), 40);
  const b24cs = responsibility(24, "CS", "ALL_DAYS", 2);
  for (const index of [27, 28, 29]) assign(index, b24cs, 35);
  const b24acc = responsibility(24, "ACC");
  assign(27, b24acc, 25);
  assign(28, b24acc, 25, "BACKUP");
  assign(30, responsibility(25, "CS"), 40);
  assign(31, responsibility(25, "ACC"), 30);
  assign(32, responsibility(25, "RETENTION"), 30);

  const window = horizon(input.month, 6);
  for (const date of window.allDates.filter(date => date < window.start)) {
    for (const [position, employee] of employees.entries()) input.guards.push({
      employeeId: employee.id, date, source: "KNOWN",
      plannedStatus: weekday(date) === offWeekday(position + 1) ? "WEEKLY_OFF" : "WORKING",
    });
  }
  return input;
}

import { describe, expect, it } from "vitest";
import { isDate, monthDates, weekday } from "../../src/engine/dates";

describe("P0 toolchain smoke", () => {
  it("runs the TypeScript date module with deterministic UTC dates", () => {
    expect(monthDates("2024-02").dates).toHaveLength(29);
    expect(weekday("2026-12-01")).toBe(2);
    expect(isDate("2026-02-29")).toBe(false);
  });
});

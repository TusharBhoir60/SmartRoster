import type { Coverage, CoverageMetrics } from "./types";

export function coverageMetrics(coverage: readonly Coverage[]): CoverageMetrics {
  let requiredHeadcount = 0;
  let fulfilledHeadcount = 0;
  let requiredProcessDays = 0;
  let fullyCoveredProcessDays = 0;
  let completelyUncoveredProcessDays = 0;
  for (const day of coverage) {
    if (!day.required) continue;
    requiredHeadcount += day.required;
    fulfilledHeadcount += Math.min(day.required, day.actual);
    requiredProcessDays++;
    if (day.actual >= day.required) fullyCoveredProcessDays++;
    if (!day.actual) completelyUncoveredProcessDays++;
  }
  return {
    requiredHeadcount, fulfilledHeadcount, requiredProcessDays, fullyCoveredProcessDays,
    uncoveredProcessDays: requiredProcessDays - fullyCoveredProcessDays, completelyUncoveredProcessDays,
    missingHeadcount: requiredHeadcount - fulfilledHeadcount,
    headcountFulfillment: requiredHeadcount ? fulfilledHeadcount / requiredHeadcount : null,
    processDayFulfillment: requiredProcessDays ? fullyCoveredProcessDays / requiredProcessDays : null,
  };
}

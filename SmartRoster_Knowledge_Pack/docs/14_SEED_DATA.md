# Deterministic fictional seed and constructive feasible witness

Purpose: demonstrate actual scheduling, not just a visually plausible dataset. All employee/brand identities fictional. Month Dec 2026, business timezone Asia/Kolkata, demo asOfDate `2026-12-01`. All employed throughout guard horizon Nov 25 2026–Jan 6 2027; one designated off/week, max6 effective consecutive working days, daily capacity100 (pod lead capacity100 for seed, configurable), no exclusive windows in healthy seed unless explicitly added. Public holidays Dec25 and Jan1 (fictional sample config, editable), employee holidays off false except E25 holiday event as below. Weekdays Mon=1..Sun=7.

## Master data
Employees E01..E32 with fictional names/codes, pods P1 E01–E08, P2 E09–E16, P3 E17–E24, P4 E25–E32; leads E01,E09,E17,E25 (working leads, no assumed administrative reduction). Brands B01..B25 (fictional display names optional, stable codes), processes CS, ACC, RETENTION, NDR. Exactly 20 single-primary brands (B01–B20), three 2-primary brands (B21–B23), two 3-primary brands (B24–B25). Every employee has one primary brand in base seed; authorized temporary cross-brand work demonstrates multi-brand schedules. Optional variant below explicitly adds a second primary brand. Count distinct primary employees per brand, not backup authorizations. No Cartesian process creation.

## B01–B20 paired coverage
For odd i in {1,3,5,7,9,11,13,15,17,19}, A=B_i, B=B_(i+1), EA=E_i, EB=E_(i+1):
- A has CS (cost25) and NDR (cost15), both ALL_DAYS, min1 each; EA PRIMARY both. EB BACKUP both at same costs. EA fixed Sunday off.
- B has CS (cost50), EXCEPT_SUNDAYS_HOLIDAYS, min1, EB PRIMARY; EA BACKUP cost50. **Exception B04**: EXCEPT_HOLIDAYS (Sunday open) to demonstrate all three modes. EB fixed Wednesday off except E06 fixed Thursday off. Each pair uses same off weekday every week.
- Witness: on open days assign all available primary obligations. On EA Sunday off, EB covers A CS+NDR (40 units) and its own B04 CS if applicable (90 total); on EB weekday off, EA covers B CS if open (90 total); otherwise no unnecessary backup. Holidays affect only B demand, not A. Fixed offs at regular cadence ensure max6 working streak.
- Additional explicitly authorized backups for change demo (not used by healthy witness): E05 BACKUP B01 CS25 and NDR15, E06 BACKUP B02 CS50. No other cross-pair authorizations in baseline.

## B21–B25
| Brand | Primary staff and processes (cost) | Operating / minimum | Offs and authorized backup |
|---|---|---|---|
| B21 | E21 CS40, E22 ACC40 | both EXCEPT_SUNDAYS_HOLIDAYS min1; Dec15 CS min2 override | both Sun; E22 BACKUP CS40; witness uses E22 CS on Dec15 in addition to ACC |
| B22 | E23 CS40 + NDR20, E24 CS40 | CS ALL_DAYS min1; NDR EXCEPT_SUNDAYS_HOLIDAYS min1 | E23 Sun, E24 Wed; preserve both CS primary when working even though min1 |
| B23 | E25 NDR50, E26 ACC40 | both EXCEPT_SUNDAYS_HOLIDAYS min1; NDR explicitly closed Dec9 | both Sun; E25 approved LEAVE Dec9 and EMPLOYEE_HOLIDAY Dec25; E26 approved COMP_OFF Dec25; no affected demand |
| B24 | E27 CS35 + ACC25, E28 CS35, E29 CS35 | CS ALL_DAYS min2; ACC EXCEPT_SUNDAYS_HOLIDAYS min1 | E27 Mon, E28 Wed, E29 Sun; E28 BACKUP ACC25 on Monday when open |
| B25 | E30 CS40, E31 ACC30, E32 RETENTION30 | all EXCEPT_SUNDAYS_HOLIDAYS min1 | all Sun |

All unlisted date/weekday overrides absent. All listed primary obligations active and all authorizations explicit. B21 override demonstrates two distinct employees for one process. B22/B24 demonstrate overlap and independent process calendars. In baseline use fixed recurring offs for a reproducible constructive witness; **flexible variant** removes fixed offs for E27–E29 and sets preferred Mon/Wed/Sun respectively (or all Sunday for stress), loads compatible guard context and tests generator's flexible choices; don't claim witness exercises flexible search by itself. Include a separate weekday-min fixture (e.g. B21 CS Tuesdays min2, E22 authorized) and actual editable UI. Guard rows use same recurring status pattern; no need to generate out-of-month demand for publication. Prior known context explicitly seeded as fixture, future provisional guards recorded. All employees active on all target days => 992 entries.

## Demonstration variants (clone baseline, don't corrupt healthy default)
- **Cross-brand leave:** Dec16 Wednesday E01 is covering B01 CS/NDR and B02 CS (90 units). E02 off, E05 working primary B05 costs40 and E06 working B06 costs50. E05 can take B01 CS/NDR (80 total); E06 can take B02 CS (100 total). Preview should show exactly three newly uncovered required process-days across two brands, then combined plan resolves all three without creating another gap. If generated schedule differs, use actual cross-brand day or witness; fixed pattern makes intended result reproducible. Leave alone is permitted if user declines backups.
- **Structural shortage:** end/remove E02's B01 backup authorizations and E05's B01 backup authorizations before target month. B01 has only E01 eligible, compulsory Sunday off and seven-day demand; daily and weekly bounds prove shortage. Do not also remove B02 backup authorization unless testing separate issue. Generate partial draft, show exact gaps, block publish.
- **Multi-resource absence:** B24 E27 absent Tue Dec15: CS remains 2 (E28,E29); ACC may need E28 backup (authorized, cost60 total). E28 absent too => CS shortage, E27/E28 unavailable, ACC gap; don't count other processes as CS. On Wed E28 already off, choose Tue for clean comparison.
- **Multiple primary brands:** add E21 PRIMARY B22 CS cost40 (E21 daily B21 CS40 plus B22 CS40; on Dec15 E22 covers extra B21 CS independently). B22 now 3 primary employees, 20 single vs5 multi retained; 33 memberships but32 people. Verify E21 leave ripple on an operating date. Use as separate variant, not base 20/3/2 count.
- **Unqualified/overcapacity/shift conflict:** separate fixtures in T07,T15,T16,T18; do not contaminate healthy sample.

## Constructive witness algorithm (not production solver)
For each date in guard horizon derive planned status from fixed weekday; apply hard exclusions. For target month, assign each working employee every active open PRIMARY responsibility; then apply only explicitly listed backup pattern and Dec15 override. Count distinct employees per process-day, sum integer costs per employee-day, verify no work on effective off/unavailable, check designated off count for complete intersecting weeks and max streak including guards. This establishes a concrete valid schedule if verified; production heuristic still must generate and pass independent validation, not return a precomputed witness or hardcoded outcomes. Add both witness and solver tests. An independent small checker used while preparing this pack is not a substitute for engine tests; see the witness audit appended below.

## Independent witness audit performed during specification preparation
Reproduce with `python reference/verify_seed_witness.py` (Python 3.9+ standard library, no app dependencies). The checker constructs the fixed witness directly, not by invoking the planned TypeScript heuristic. It verifies active authorization, exclusions, primary obligations, distinct staffing, integer capacity, weekly offs, guard streaks and scenario-specific shortages. Actual output:

```
Healthy witness: 32 employees, 25 brands, primary mix {1: 20, 2: 3, 3: 2}, 992 employee-days, 41 responsibilities, 1179 required process-days, 1211 required headcount slots, 1251 assignments, peak daily capacity 90/100, zero gaps.
Cross-brand leave: 3 gaps across 2 brands; authorized combined resolution zero gaps, peak capacity 100/100.
Multi-resource absence: one absent leaves CS covered; ACC backup resolves; two absent create CS and ACC gaps.
Structural variant: B01 has 8 uncovered process-days (CS/NDR x four Sundays); no authorized backup.
```

This proves only the documented constructed examples under their simplified fixture assumptions. It does not test the real generator, flexible-off search, database, UI, shift compatibility, or deployment. Do not use the witness as a hardcoded production response.

# Assessment evidence for the P5 release candidate

The independent re-verification of `33e24fc` confirmed the five original fixes and reran the full local evidence suite. The subsequent hardening checkpoint verified duplicate Add/Edit behavior for A08/A17 and bounded exact-impact previews for A16. Release preparation independently replayed the hardened application at `9bd4f53`. The matrix below describes verified local workflows. [P5 results and hosted gates](../../docs/20_RELEASE_REPORT.md) [Independent audit](../../docs/16_ENGINEERING_AUDIT.md) · [Correction verification](../../docs/17_AUDIT_RESOLUTION.md) · [Release verification](../../docs/18_RELEASE_VERIFICATION.md)

The evidence was exercised on local PostgreSQL 14 and in Chrome against the production Next.js build. All 18 items were reviewed against the release checklist. Public smoke and candidate-owned deliverables remain pending. [Assessment checklist](../docs/15_ASSESSMENT_COMPLIANCE.md)

| ID | Local evidence | Verification |
|---|---|---|
| A01 | An isolated private workspace loads 32 persisted employees and generates from those records. Reload returns the saved roster. | T01 integration and T28 browser. |
| A02 | The sample contains four pods with leads, 25 brands and four processes. Team edits pod and employee records. Pod view identifies eligible, vacant and replacement leads and retains the published label. | T01/T02/T29 integration, T28/T29 and EA-05 Chrome. |
| A03 | The deterministic seed has 20 brands with one primary employee, three with two and two with three. | T01 engine and integration round trip. |
| A04 | B21 CS displays 2/2 on Dec 15. B24 distinguishes coverage by process when one of three CS employees is absent. | T06 and T13 engine. T28 and T13 browser. |
| A05 | After the manager adds a second permanent primary allocation, E21 holds B21 CS and B22 CS with a combined workload of 80. The browser shows both affected duties when leave is previewed. | T07, T17 and T32 engine. T17 and T32 browser. |
| A06 | Allocation forms add and edit authorized duties. An end date stops future authorization. Regeneration reconciles the superseded exception and retains its published history. | T02/T29 and EA-02 integration, T32 Chrome. |
| A07 | All three operating modes are selectable, and the engine distinguishes their Sunday and holiday coverage. | T03 and T04 engine, T28 browser. |
| A08 | Effective process rules, weekday minimums and date overrides are editable. Duplicate Add rejects the existing key in preview and save. Explicit Edit changes the intended override, with both affected dates, persisted coverage and process scope checked. | T03/T04/T09 engine, T02/T29 and EA-01 integration, T33, EA-01 and release-hardening Chrome. |
| A09 | Employee availability is independent of operating calendars. Availability, weekly offs, holidays and past context are managed in Team and Settings. Holiday moves retire the source date. | T08–T11 engine, T10 and EA-01 integration, T28/T29 and EA-01 Chrome. |
| A10 | The healthy December roster has 992 employee days and fills 1,211 slots. October's empty scope cannot publish. Intentional zero demand with employee scope retains N/A coverage. | T01 and EA-04 engine and integration, T28 and EA-04 Chrome. |
| A11 | The validator detects staffing, availability, authorization, capacity and configured shift conflicts with actions. The grid shows the exact required and valid counts. | T06–T16/T27 engine, T28/T29 browser. |
| A12 | The Dec 16 E01 leave cascades into three gaps across two brands. Preferred offs yield warnings and compulsory offs are preserved. | T09/T17/T22/T32 engine, T17/T32 browser. |
| A13 | Raising B01 CS to four on Dec 16 produces a proof that at most two employees can cover it. The roster stays a partial draft and publication is disabled. | T12 engine and T12/T33 browser. |
| A14 | Company, pod, brand, process and employee views share a calendar with staff and cell details. Pod grouping evaluates leadership for the displayed dates. | T28 and EA-05 Chrome. |
| A15 | A flexible off swap and an authorized backup persist. A primary release requires a reason. Still-effective releases and locks survive reconciliation. | T20/T29 Chrome, T20/T23 and EA-02 integration, EA-02 engine. |
| A16 | Leave previews rank backups and recheck customized combinations before save. Leave alone and valid partial repairs are supported. The commit revalidates and rejects unsafe or stale changes. Live, draft and published versions remain distinct. Dense month-long previews report exact impact and a visible recommendation limit while another workspace loads its roster. | T13/T17/T21/T24 and EA-03 Chrome, T18/T21/T24/T25 and EA-03 integration, release-hardening Chrome. |
| A17 | A B21 CS minimum rise from one to two displays 1/2, recommends E22 and preserves unaffected work and published history. A moved date override restores the old date's recurring rule. An unfillable change displays a partial draft. | T33 and T12/T33 Chrome, EA-01 integration. |
| A18 | The documented fictional seed and its assumptions remain in place. Pods, employees, brands, processes and allocations are editable without source changes. Date and lead lifecycle regressions cover subsequent edits. | T01/T02/T29 and EA-01 integration, T20/T29, T32, EA-01 and EA-05 Chrome. |

## Release work

The assessment's 18 functional items passed local review. The full P5 production-build replay, 192-case oracle, migrations, seed, safe cleanup and quota probes passed. T30's hosted portion remains pending. The README, eight answers, approach note and demonstration script are present. The public app, remote repository access, recording, LinkedIn and verified submission remain outstanding. [Release report and submission checklist](../../docs/20_RELEASE_REPORT.md) · [Frozen requirements](../docs/15_ASSESSMENT_COMPLIANCE.md)

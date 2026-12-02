# DataStraw assessment compliance gate

Baseline v1.1 — source rechecked against the supplied seven-page `AI_Internship Assessment.pdf`, SHA-256 `1b812af9ab3623fc9ce378e109634b89373878a7bb2caca0b8c2f1a9dca22dd2`. This checklist supplements `01_REQUIREMENTS.md`; the PDF remains authoritative. All items below are planned, NOT implemented or verified unless recorded with actual evidence. Do not mark a feature complete because a specification, screenshot, seed witness, or mock exists. The original PDF is not copied into the public-repository pack; retain it privately for reference.

## Core application acceptance checklist

For each item record actual test/command, source path or browser reproduction, outcome and commit. A browser smoke test must exercise persisted data, not merely a static fixture. References are PDF page/section and existing test IDs.

| ID | Source | Required evidence | Tests |
|---|---|---|---|
| A01 | p1 §1; p2 §2,3A | Browser-based operational planner backed by central persistent database; at least 30 employees loaded | T01,T29,T30 |
| A02 | p2 §3A | Multiple brands, pods and pod leads, multiple processes; employee-to-pod/lead relationships visible and editable | T02,T28,T29 |
| A03 | p2 §3A; p4 §4 | ~80% single-primary brands covering all their configured processes, remaining brands generally 2–3 primary employees | T01 |
| A04 | p2 §3A | Different employees handling different processes in one brand, shared process assignments, and process requiring >1 distinct employee | T01,T06,T13 |
| A05 | p2 §3A; p3 §3C | Employees can hold multiple brand/process assignments, including permanent primary duties across brands; show a working cross-brand schedule and leave cascade | T07,T17,T32 |
| A06 | p2 §3A | Manager can add, edit, remove/end resource assignments without modifying code; changes persist | T02,T20,T29 |
| A07 | p3 §3B | All three recurring calendar modes: 365 days including Sundays/holidays; every day except holidays; Sundays and holidays off | T03 |
| A08 | p3 §3B | Distinct rules within same brand; day-specific minimum headcount; different weekly-off patterns within a brand | T03,T04,T09 |
| A09 | p2 §2; p3 §3B–C | Employee calendar distinct from client calendar; configurable availability, weekly offs, public holidays, planned leaves, approved comp-offs | T03,T08–T11,T29 |
| A10 | p3 §3C | Select different months; generate whole team roster from current rules, including all employees; show working/off and daily process coverage | T01,T28 |
| A11 | p3 §3C–D; p4 §3D | Detect lack of available assigned employee, insufficient staffing, leave/off clashes, overlapping responsibilities, incompatible shifts; display why | T06–T16,T27 |
| A12 | p4 §3D | Detect cross-brand ripple and configured preference violations; mandatory coverage takes priority over preferred off, not compulsory unavailability | T09,T17,T22,T32 |
| A13 | p3 §3C; p4 §3D | Impossible roster produces explicit conflict/partial draft; never silently pass; explain action needed | T12–T14,T21 |
| A14 | p4 §3E | Company-wide complete roster; pod-wise under lead; brand-wise assigned employees/processes and coverage; process-wise staffing/schedules; employee-wise work/off/holiday/leave | T28 |
| A15 | p4 §3E | Manual schedule edits AND manual assignment edits, validated using common engine; persisted permitted edits and explicit conflicts | T20,T23,T29 |
| A16 | p2 §2; p4 §3F | Post-generation leave/availability change flags gaps, helps identify resolution; check one-of-three remaining staff coverage; no complete manual rebuild | T13,T17–T21,T24 |
| A17 | p2 §2; p4 §3F | Post-generation brand/process rule change revalidates existing roster without full manual rebuild, preserves unaffected work, handles unresolved shortage | T33 |
| A18 | p4–5 §4 | Realistic fictional data; documented assumptions and relevant editable configuration; extension to new staff, brands, processes and rules without major code changes | T01,T02,T29 |

## Optional features — PDF p5 §6

| Feature | Decision for MVP |
|---|---|
| Fair weekly-off distribution | Basic deterministic fairness tie-breaker; advanced fairness deferred |
| Preference-based scheduling | Adopt basic preferred-off handling and warnings |
| Automatic regeneration after approved change | Defer unattended auto-regeneration; manager-controlled preview/revision fulfills core change handling |
| Backup resource recommendations | Adopt authorized, capacity-aware ranked recommendations |
| Alternative roster plans | Defer general comparison; before/after impact preview is not a full alternative-plan optimizer |
| Approval workflows | Defer multi-role approval; simple validated publication only |
| Notifications | Defer |
| CSV/Excel/Google Sheets export | CSV only if time permits; others deferred |
| AI-assisted conflict explanations | Defer LLM; deterministic explanations meet mandatory need |
| Dynamic new brands/pods/processes | Adopt as editable master data for flexibility |

Optional means optional in the PDF; do not sacrifice mandatory behavior to add these. Advanced engineering features such as capacity units, six-day streak, proof classification and snapshots are our assumptions/design choices, not additional official requirements.

## Submission acceptance — PDF pp6–7 §§7–10

- [ ] Public working app URL, realistic sample data, tested in a fresh browser without local setup.
- [ ] Accessible GitHub repository with source, README, setup instructions, `.env.example` if applicable; no credentials.
- [ ] Accessible 3–5 minute demo video, showing generation, different brand schedules, conflict detection and a post-generation change.
- [ ] Short approach note, architecture and key decisions; 2–3 sentence email summary.
- [ ] Accessible LinkedIn profile link supplied by candidate.
- [ ] README explicitly answers all eight questions listed in `13_DEPLOYMENT.md`, using actual code and test evidence.
- [ ] Verify email recipients and subject against PDF: primary `ozair.shaikh@datastraw.in` and `aryan.jaiswal@datastraw.in`; CC printed `talent@datastraw` is incomplete-looking, verify rather than infer; subject `Smart Roster Management System Assignment - [Your Full Name]`.
- [ ] Email includes application URL, repository, LinkedIn, 2–3 sentence approach note, plus video link to meet §7. Candidate verifies/sends.

Time: four-day deadline, expected 1.5–2 focused days. Do not infer a calendar due date from the PDF alone. Engineering evaluation: problem breakdown, data modelling, scheduling logic, effective use of tools, trade-off explanations and reliable conflict detection. Any tech stack/AI development tool permitted (p5 §5). Do not describe additional design choices as official mandates.

## Release gate and limitations

At every phase gate check relevant A IDs, and at release review all A01–A18 and submission checkboxes. Add evidence to progress/TASKS.md or an evidence table linked from it. No silent exclusions; if a mandatory item fails, fix it before release or explicitly report the incomplete requirement to the owner. Optional cuts may be recorded without blocking release. This audit checks specification coverage only, not application compliance. Existing constructive witness verifies the separate seed example; actual engine, database, UI, public deployment and candidate-owned deliverables remain unverified.

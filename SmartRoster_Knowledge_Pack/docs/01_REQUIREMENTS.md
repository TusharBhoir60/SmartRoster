# Assessment requirements and traceability

## Sources
S1: `AI_Internship Assessment.pdf`, DataStraw Tech Internship Assessment Test, pp. 1–7. This is the authoritative assignment. S2: `Smart Roster Management System Understanding & Open Questions.pdf`, Dec 2 2026, pp. 1–3, initial interpretation/defaults. S3: `Pasted markdown.md`, earlier ChatGPT architecture review, lines 199–391 (algorithm/model/capacity/backup/weekly-off), 445–459 (solver trade-offs), 551–620 (tests/limitations). S4: Gemini proposal and later Hybrid V1/V2, adversarial review and decision-freeze discussion in this project chat. S2–S4 are design input, not new official requirements. This pack supersedes inconsistent earlier suggestions, notably arbitrary scores, unsupported <15 ms claim, unrestricted allocation and floating-point workload. See decisions register.

## Mandatory traceability (all status NOT IMPLEMENTED)
| ID | Source | Requirement | Planned implementation | Test IDs |
|---|---|---|---|---|
| R01 | S1 pp1–2 §2/3A | Central editable employees, brands, pods, leads, processes, allocations; 30+ staff | Master data UI/services | T01,T02,T29 |
| R02 | S1 pp2,4 §3A/4 | ~80/20 single/multi resource mix, process split and overlap, cross-brand assignment, multi-person process demand | Seed, allocation model | T01,T06,T07 |
| R03 | S1 p3 §3B | 365 days; daily except holidays; Sundays+holidays off; process-specific calendars, weekday/date minimums, different weekly offs | Calendar engine/config | T03,T04,T05 |
| R04 | S1 pp2–3 §2/3C | Configurable availability, weekly offs, leave, approved comp-offs, employee holidays; employee calendar distinct from brand | Availability/planner | T03,T08–T11 |
| R05 | S1 p3 §3C | Generate selected monthly roster for whole team; show working/off and coverage; handle impossible schedules | Solver, validator, grid | T01,T12,T13,T14,T28 |
| R06 | S1 pp3–4 §3D | Detect no coverage, insufficient staffing, overlaps/incompatible shifts, weekly off/leave clashes, cross-brand effects and violated rules/preferences | Validator + simulator | T06–T11,T15–T21 |
| R07 | S1 p4 §3D | Mandatory vs preferences, explain unresolved conflicts | Conflict codes, priorities | T12,T14,T22 |
| R08 | S1 p4 §3E | Company, pod, brand, process and employee views | Reusable matrix | T28 |
| R09 | S1 p4 §3E | Edit assignments and schedules with validation | Editor/service | T20,T23,T29 |
| R10 | S1 p4 §3F | Demonstrate change after generation, evaluate sole or multi-resource coverage, help identify resolution | Impact preview, safe backups | T17–T21,T24 |
| R11 | S1 pp4–5 §4 | Realistic configurable sample data; clearly documented assumptions; flexible configuration | Seed + rule UI + docs | T01–T05,T29 |
| R12 | S1 pp6–7 §7–10 | Public app, repo/setup/env example, video 3–5 min, approach note, LinkedIn, README 8 answers, submission email | Release checklist | T30 |

For item-by-item acceptance evidence and the final release gate, see `15_ASSESSMENT_COMPLIANCE.md`. R02 additionally requires T32 (multiple primary brands), and R10/R03 require T33 (post-generation client-rule change).

## Optional features (S1 p5 §6)
Fair offs, preference scheduling, automatic regeneration after approved changes, backup recommendations, alternative plans, approvals, notifications, export, AI explanations, dynamic new brands/pods/processes. Dynamic CRUD is adopted anyway to satisfy central data/configuration; backup suggestions and basic preference handling adopted; auto-regeneration is explicit manager-controlled revision, not automatic overwrite. Others deferred per scope. S1 allows any stack and AI-assisted development; engineering reasoning and reliable scheduling matter, not handwriting code.

## Submission facts (S1 p6)
Four-day deadline; expected focused effort 1.5–2 days. Public working URL with sample data; GitHub repository, README, setup instructions, `.env.example` where applicable; 3–5 minute walkthrough showing generation, different brand schedules, conflicts and a change; short approach note; accessible LinkedIn. README must answer all eight prompts transcribed in `13_DEPLOYMENT.md`. Email primary recipients `ozair.shaikh@datastraw.in`, `aryan.jaiswal@datastraw.in`; CC printed as `talent@datastraw` (incomplete-looking, verify with assignment contact; do not invent domain). Subject `Smart Roster Management System Assignment - [Your Full Name]`. Include application URL, repository, LinkedIn and 2–3 sentence approach note; include demo link as required deliverable. User supplies their actual name/link and records/sends submission.

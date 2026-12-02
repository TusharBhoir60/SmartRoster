# Deployment and assessment submission

## Local and public deployment
Use actual locked toolchain, `.env.example` with placeholders (e.g. database URL, any runtime direct connection variable if actual Prisma setup requires it), `.gitignore` real `.env*` except example, migrations and deterministic demo seed. Verify local setup from clean checkout. Use Neon PostgreSQL and Vercel Next.js; confirm current official library/hosting requirements during implementation. Do not guess connection/pooling or migration commands. Use appropriate pooled runtime and migration connection if required by installed version; never run reset/seed destructively against shared production data. Scope workspaces and lazy fixture initialization. Owner authorizes external provisioning/deploy/push. Run typecheck/lint/tests/build, verify fresh browser public URL without local setup, verify reset and second workspace isolation. Record actual deployment URL, version/commit, known limitations and actual benchmark. No secret values in repo, screenshots, logs or video.

## Submission checklist (source: S1 p6)
- [ ] Public working application URL with realistic sample data; verified fresh session.
- [ ] GitHub repo accessible, source, README and setup commands, `.env.example` if applicable.
- [ ] 3–5 minute video link showing roster generation, different brand schedules, conflicts and post-generation change.
- [ ] Short approach note (APPROACH.md + 2–3 sentence email summary).
- [ ] Accessible LinkedIn profile link (owner supplies).
- [ ] Eight README questions answered using actual implementation, not merely planned design.
- [ ] Send only after owner verifies links and recipient details. Primary: `ozair.shaikh@datastraw.in`, `aryan.jaiswal@datastraw.in`. CC printed `talent@datastraw` — verify full address; do not invent. Subject: `Smart Roster Management System Assignment - [Your Full Name]`.

## README required eight questions
1. How did you model employees, brands, processes, pods, and their relationships?
2. How does your system generate a roster and determine whether it satisfies the required constraints?
3. How did you handle the difference between single-resource brands and brands with multiple employees?
4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?
5. How does your system handle conflicting requirements or insufficient staffing?
6. Which parts of the process did you automate, and which did you leave under human control? Why?
7. If the company doubled its team and brand count, what would you change about your solution?
8. If you had one additional week to work on this, what would you improve first?

Answer concisely with actual modules and tests. Discuss primary/backup relationships, independent calendar/demand validation, proven vs unresolved status, preserve weekly off/leave, manual policy/authorization/approval, benchmark/indexing/possible exact solver, next improvement based on measured weakness. Include architecture diagram, explicit assumptions and limits, setup/seed/test/build commands, screenshots if useful, measured runtime and test outcomes, demo flow. No claim of exact solver/optimality, real workload, all HR rules, or measured <15 ms.

## Video outline (target 4 minutes)
0:00–0:30 explain operational problem and 80/20 distribution, pods/allocations. 0:30–1:25 generate healthy month, coverage metrics, three calendars and five views (brief). 1:25–2:25 preview cross-brand leave, show gaps and safe candidates, combined validation, save revision. 2:25–3:15 show multi-resource absence and sole-resource shortage (proof vs unresolved). 3:15–4:00 show engine/test architecture, explain trade-offs and limitations. Record actual deployed or verified local app; avoid hardcoded metrics; confirm video link access. Owner records and submits.

## Suggested approach note (adapt after actual implementation)
SmartRoster models brand/process operating demand independently from employee availability and preserves normal client allocations. A deterministic TypeScript planning engine validates coverage, capacity and authorization, explains unresolved shortages, and simulates availability changes with safe backup options before saving roster revisions. Replace planned claims with actual verified implementation details; state key limitations openly.

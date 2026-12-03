# Technical approach

A brand being open tells us what work needs coverage. An employee being at work tells us who might cover it. SmartRoster resolves those calendars separately and joins them through an explicit, effective-dated authorization for each employee and responsibility. It counts distinct people for headcount and sums their workload across every assigned brand.

The deterministic planner preserves primary allocations, places mandatory offs and fills gaps in order of the fewest eligible backups. A separate validator checks the actual plan before publication. When requirements exceed a defensible staffing bound, the manager sees the bound and the shortage. Bounded repair can also leave a draft unresolved for further review.

For a leave request or changed staffing minimum, the manager previews the impact on the existing schedule. Recommendation work has a shared budget so a dense request can return exact gaps and partial suggestions while other sessions remain responsive. A commit checks the revision and recomputes the selected combination in a database transaction. Published versions freeze their configuration, which lets an evaluator compare today's operational impact with the schedule originally approved. [Implementation](src/engine) · [Verification](docs/19_RELEASE_HARDENING.md)

## Two-sentence submission summary

SmartRoster generates monthly schedules from client operating calendars, employee availability and explicit primary and backup assignments, then independently verifies staffing and workload constraints. Managers can preview cross-brand leave or a new client minimum, save a validated repair, and compare the revised draft with the original published roster.

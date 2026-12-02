# Agent instructions — SmartRoster

## Mission and authority
Build the assessment-ready SmartRoster MVP from the frozen Hybrid V2 design. Solve operational coverage and conflict detection, not merely a calendar. Work independently on routine decisions; do not redesign the stack, weaken business constraints, or add optional features at the expense of required ones.

Read first: `docs/00_PROJECT_SPEC.md`, `docs/01_REQUIREMENTS.md`, `docs/15_ASSESSMENT_COMPLIANCE.md`, `docs/02_BUSINESS_RULES.md`, `docs/11_IMPLEMENTATION_PLAN.md`, `progress/CURRENT_STATE.md`, `progress/TASKS.md`, `progress/KNOWN_ISSUES.md`. Then read the relevant detailed documents for your phase. Inspect code, Git status, existing tests and actual installed dependency versions. If the host tool does not auto-load this file, explicitly read it.

Authority: original assessment > accepted business rules/decision register > specialized design specs > implementation plan > progress notes. Tests are executable evidence, not authority to change requirements. Conflicts must be logged; never quietly choose a rule that makes testing easier. Preserve user changes and do not overwrite unrelated files. If a decision is not specified, use the smallest reversible engineering default consistent with rules and record it; escalate only if it changes business meaning, scope, security, or a material architecture choice.

## Autonomous workflow
- Implement the next authorized phase end to end. You may continue across phases when explicitly authorized and all previous gates pass. No routine approval for files, functions, tests or ordinary bug fixes.
- Implement, run tests, debug, rerun. Do not leave a phase with known required correctness failures. If an optional feature blocks a gate, defer it explicitly rather than weakening mandatory behavior.
- Use a single writer per branch; independent reviewers should inspect first and report reproducible findings. Do not run multiple agents editing the same files simultaneously.
- Run relevant commands yourself when tools permit. Record commands, exit codes, failures, and what was not run. No fabricated test counts, benchmarks, migrations, deployment or completion claims. No deletion of failing tests just to pass. Update expectations only if justified by the authoritative rules.
- Keep engine pure: no Prisma, React, Next.js, system clock, randomness, environment variables or network. Input includes date/context/policy explicitly. Stable ordering and budgets are deterministic.
- Never trust client-provided validation results; revalidate on server. Keep credentials private. No destructive DB reset, production migration, paid provisioning, external submission or push without authorization; use local/demo scoped reset only when authorized.
- At each completed gate, run typecheck, lint, relevant tests and applicable build. Record actual results and commit a verified checkpoint if Git permissions permit. Do not overwrite the user's uncommitted work. If not authorized to commit, record diff/state and suggested commit.
- Before compaction, end of session, or a blocker: update progress files with current phase, completed task IDs, failing tests, actual commands/results, next step, exact paths, checkpoint and unresolved decisions. If execution is interrupted, the next session must be able to resume from code + files without prior chat.

## Stop conditions
Stop for conflicting required policy, a major scope/architecture change, secrets/external access, destructive action, or a material blocker after bounded investigation (try at least a targeted reproduction and plausible fix; don't spin indefinitely). Report evidence, what you tried, safest default and next action. Do not ask the user for routine choices. Do not falsely promise background execution; agent/runtime limits may interrupt a session.

## Required gates
See `docs/11_IMPLEMENTATION_PLAN.md` and `docs/09_TEST_PLAN.md`. Do not mark acceptance tasks complete without evidence. Core requirements and safety-critical tests take precedence over UI extras. Check relevant A01–A18 items in `docs/15_ASSESSMENT_COMPLIANCE.md` at each gate; at release record evidence for all mandatory items and submission deliverables. Keep a recoverable Git checkpoint before high-risk refactors.

## Final phase report
What changed; files; tests/typecheck/build with actual outcomes; risks/limitations; changes to decisions; next authorized phase; checkpoint. Record status even for partial work. Do not claim a public URL or demo video unless actually verified.

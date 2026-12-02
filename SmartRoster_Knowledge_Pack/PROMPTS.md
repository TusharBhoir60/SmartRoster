# Reusable coding-agent prompts

Use one substantial objective instead of repeated small prompts. Tool permissions and context limits differ by IDE/CLI; no specific agent is assumed. Load `AGENTS.md` explicitly if needed. Run one writer at a time.

## Start / resume an autonomous session

> Read AGENTS.md, docs/00_PROJECT_SPEC.md, docs/01_REQUIREMENTS.md, docs/02_BUSINESS_RULES.md, docs/11_IMPLEMENTATION_PLAN.md and progress/*.md. Inspect the repository, Git status and existing verification evidence. Read the phase-specific specs before editing. Implement the next incomplete phase fully, including tests and fixes. You are authorized to continue through subsequent local development phases only when each preceding gate passes; stop before external deployment or destructive operations that require permission. Do not interrupt me for routine engineering choices. Preserve the frozen business rules and architecture, maintain progress files, and create verified Git checkpoints if authorized. If a required test fails, reproduce and fix rather than weakening the test. Stop for a genuine blocker and report evidence. At completion, give actual command results, limitations and next task. No fabricated results.

For tighter scope append: `Stop after phase P2; do not start P3.` For a fresh repository start at P0. If interrupted, reuse the same prompt; do not reinitialize an existing app.

## Independent adversarial review (read-only first)

> Read the frozen specs, especially docs/06_CONSTRAINT_SPEC.md, docs/09_TEST_PLAN.md and docs/10_EDGE_CASES.md. Inspect actual code and run safe local tests. Review scheduling correctness, primary preservation, calendar boundaries, backup authorization/capacity, transaction isolation, stale previews and assessment traceability. Return findings ranked by severity with file/line references, a minimal reproducible case, expected vs actual behavior, and a proposed targeted fix. Distinguish confirmed defects from hypotheses and limitations. Do not redesign the system or edit files until asked; do not claim tests you did not run.

## Fix review findings

> Read AGENTS.md and the review findings. Reproduce each confirmed issue, add regression tests that fail before the fix where practicable, implement minimal corrections, rerun full applicable verification and update the progress/decision documents. Preserve working functionality and accepted policies. Leave unresolved findings visible; never mask failures.

## Release session

> Follow docs/13_DEPLOYMENT.md. Complete the production build and local end-to-end smoke checks. Prepare README, approach note, .env.example and demo script with actual verified data. Request authorization or credentials only for necessary external deployment steps. Do not send the assessment email or claim a deployed URL/video without verification.

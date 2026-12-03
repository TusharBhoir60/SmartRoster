# Current implementation state

**P5 local release preparation passed on application checkpoint `9bd4f53`.** The release README, eight assessment answers, approach note, deployment and rollback runbook, public smoke checklist and four-minute demonstration script are ready. The public submission decision is NO-GO pending an authorized deployment, hosted evidence and candidate links. [Final release report](../../docs/20_RELEASE_REPORT.md) · [Approach note](../../APPROACH.md)

## Verified locally

- The assessed application runs against PostgreSQL with cookie-scoped workspaces, revision CAS and immutable roster snapshots. Master data forms, monthly generation, validated manual edits and all five roster perspectives run against persisted data.
- The December seed fills all 1,211 required staffing slots across 1,179 required process days, with 32 employees and 992 employee days. All 29 original engine tests still pass alongside the new regressions.
- Browser tests verified cross-brand leave, coverage after one of three staff takes leave, multiple permanent primary brands, and a post-generation client minimum edit. Draft, live and published modes stayed distinct. An impossible requirement retained an explicit shortage and was blocked from publication.
- The hardening gate passed 36 engine tests, 19 PostgreSQL integration tests and 15 Chrome tests. Typecheck, lint with zero warnings, production build, npm audit, fresh migration and seed, the Python witness and the 192-case audit oracle passed. [Run details](SESSION_LOG.md) · [A01–A18 local evidence](ASSESSMENT_EVIDENCE.md)

## Development startup

Manual Chrome acceptance passed against the regular localhost:3000 dev server after configuring its own PostgreSQL URL in an ignored `.env` and applying both migrations. The UI exposes bootstrap failures and retry across all pages. Local replay covered all five views, saved a validated backup lock, detected three cross-brand leave gaps, and confirmed the draft survived refresh. [Local setup](../../README.md#run-locally) · [Verification log](SESSION_LOG.md)

## Next work

The owner must identify and authorize the Neon and Vercel projects, configure secrets through the providers, and confirm the intended GitHub repository and evaluator access. The configured origin returned HTTP 404 anonymously. Confirm capacity for the panel, establish a recovery point, migrate, schedule cleanup and run the two-profile public smoke in the release report. Record actual deployment and evidence before approving public submission. The owner records the video, supplies LinkedIn and confirms submission details. [Deployment procedure and acceptance record](../../docs/20_RELEASE_REPORT.md#deployment-runbook) · [Local A01–A18 evidence](ASSESSMENT_EVIDENCE.md)

The local release replay passed 36 engine, 19 database and 15 Chrome tests. Five dense previews returned 59 exact missing slots and each independent read returned first. Restore the verified source from Git and follow the [application README](../../README.md) to repeat.

# Known issues and open work

P0 foundation is verified. The entries below track remaining engineering checks, assumptions and external work.

| ID | Severity | Status | Description / next step |
|---|---|---|---|
| K01 | Critical | OPEN | Implement and test independent validation; no verified engine output yet. |
| K02 | High | OPEN | Constructive witness independently passed; verify actual full healthy seed generation and flexible off variant. |
| K03 | High | OPEN | Implement guard context, partial employment policy, lock handling; test boundary cases. |
| K04 | High | OPEN | Actual Prisma migration, version/CAS and workspace isolation need integration tests. |
| K05 | Medium | OPEN | Measure performance/heuristic failures; no promised runtime/optimality. |
| K06 | Medium | LIMIT | Workload values and weekly policies are fictional assumptions; no hourly coverage/payroll guarantees. |
| K07 | High | EXTERNAL | Deployment authorization/credentials, public smoke, video/LinkedIn, incomplete CC verification. |

New issue template: ID, severity, reproducible input, expected vs actual, command/output, relevant paths, owner, fix/test/commit, status. Preserve unresolved findings; never delete because they are inconvenient.

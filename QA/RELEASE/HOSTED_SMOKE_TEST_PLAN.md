# SmartRoster — Hosted Smoke Test Plan (Neon + Vercel)

**Status:** **PENDING** (Execute immediately after production deployment; **do not** run against shared production with real personal data or destructive reset scripts.)

---

## Pre-Flight Checks (Before Browser Smoke)
1. **Deployment Metadata Record:** Record deployed URL (`https://...`), Vercel deployment ID, Git SHA (`3e80038` / `dc75077` / final HEAD), Vercel Node version (`24.x`), Vercel region, and Neon region.
2. **Cookie & Origin Security Probe:**
   - Open Developer Tools → Network on first visit to `/`.
   - Confirm `GET /` and `GET /favicon.ico` return HTTP **`200`** with **`0` browser console/page errors**.
   - Confirm `POST /api/workspace` (`op: "bootstrap"`) sets cookie `smartroster_workspace` with `HttpOnly`, `SameSite=Lax`, `Secure`, and `Max-Age=1209600` (`14` days).
   - From another origin (or `curl -X POST https://<app>/api/workspace -H "Origin: https://evil.example" -H "Content-Type: application/json" -d '{"op":"bootstrap"}'`), confirm HTTP **`403 FORBIDDEN`**.
   - If using a custom domain (not `*.vercel.app`), confirm `POST /api/workspace` from the canonical custom HTTPS origin succeeds (`200`).

---

## Hosted Browser Smoke Matrix (Use 2 Independent Browser Profiles: Profile A & Profile B)

| Step | Profile | Action | Expected Result | Status |
|---:|---|---|---|---|
| 1 | A & B | Visit `/` in two separate incognito/profile windows simultaneously | Each loads independent fictional seed: `32 employees · 25 brands · 4 pods`, `0` console errors | Pending |
| 2 | A | Generate `December 2026` roster | `100%` fulfilled (`1,211 of 1,211 required slots`), `1,179` process-days, `0` gaps; grouped warnings card (`167 warnings`) | Pending |
| 3 | A | Check `Company`, `Pod`, `Brand`, `Process`, `Employee` views | All 5 views render consistently; `Process` filter option reads **`"All processes"`**; `B01` open Dec 6 & Dec 25, `B21` closed Sundays & Dec 25 | Pending |
| 4 | A | Click `Publish draft` | Transitions to `Published 1` (`"Roster published. Its snapshot is now preserved."`) | Pending |
| 5 | A | Click `Preview a change` → `Aarav Rao` (`E01`) `Leave` starting `2026-12-16` → `Preview impact` | Shows `0 → 3 missing slots` (`Juniper Parcel · CS`, `Juniper Parcel · NDR`, `Cedar Loom · CS`), backup options `Kabir Das` + `Nisha Sethi`, measure preview ms | Pending |
| 6 | A | Click `Save change and selected backups` → `Publish draft` | Saves Draft 2 (`0` missing slots, `E01` = `L`), then publishes **`Published 2`** | Pending |
| 7 | A | Toggle `Published snapshot` → `Version 1` vs `Version 2`, and `Live operations` | `Version 1` shows `E01` = `W`; `Version 2` & `Live operations` show `E01` = `L` and `0` missing slots; browser reload retains `Published 2` & `E01` = `L` | Pending |
| 8 | B | Check Profile B independently after all edits in Profile A | Profile B retains its own untouched workspace/revision without seeing Profile A's `E01` leave | Pending |
| 9 | B | Test validation guardrails (`Team -> Availability`: start=`2026-12-16`, end=`2026-12-16`, note=`test`; `Clients -> Brand processes` edit) | Availability returns HTTP `400` validation message and **preserves** inputs; Brand & Process fields disabled on edit | Pending |
| 10 | B | Switch `Planning month` to `2027-02` and click `Generate roster` | Displays warning notice (`incomplete boundary context`), disables `Publish draft`, groups `186 · Missing boundary context` errors | Pending |
| 11 | Ops | Execute one dry/idle check of `npm run db:cleanup` on scheduled runner with pooled `DATABASE_URL` | Exits `0` without errors (processes `0` or expired workspaces safely without affecting active Profile A/B) | Pending |

---

## Hosted Sign-Off Log (Fill During Real Deployment)
- **Public URL:** `PENDING`
- **Deployed Commit SHA:** `PENDING`
- **UTC Verification Timestamp:** `PENDING`
- **Cold-Start Response Time / Warm Roster Read Time / Preview Time:** `PENDING`
- **Hosted Smoke Verdict:** `PENDING`

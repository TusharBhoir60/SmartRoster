"use client";

import { useCallback, useEffect, useState } from "react";
import type { BackupSelection, Conflict } from "../engine";
import type { Change, ChangePreview, RosterBase, RosterMode, RosterView, RunSummary, WorkspaceConfig } from "../lib/contracts";
import { ChangePanel } from "./change-preview";
import type { ChangeTarget } from "./change-preview";
import { MasterData } from "./master-data";
import type { SetupPage } from "./master-data";
import { RosterGrid } from "./roster-grid";
import { asRequestError, ErrorNotice, humanDate, Icon, startWorkspace, workspaceApi } from "./ui";
import type { RequestError } from "./ui";

const defaultMonth = "2026-12";
const destinations = [{ name: "Roster", icon: "calendar" }, { name: "Team", icon: "team" },
  { name: "Clients", icon: "clients" }, { name: "Settings", icon: "settings" }] as const;
type Page = "Roster" | SetupPage;

function binding(view: RosterView): RosterBase {
  return { month: view.month, revision: view.revision, baseRunId: view.baseRunId };
}

export function WorkspaceApp() {
  const [page, setPage] = useState<Page>("Roster");
  const [month, setMonth] = useState(defaultMonth);
  const [mode, setMode] = useState<RosterMode>("draft");
  const [version, setVersion] = useState<number | undefined>();
  const [preview, setPreview] = useState<{ key: number; target: ChangeTarget } | null>(null);
  const [view, setView] = useState<RosterView | null>(null);
  const [configuration, setConfiguration] = useState<WorkspaceConfig | null>(null);
  const [error, setError] = useState<RequestError | null>(null);
  const [loadError, setLoadError] = useState<RequestError | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const [refreshKey, refresh] = useState(0);
  const monthState = view?.month === month ? view : null;
  const current = monthState?.mode === mode && (mode !== "published" || !version || monthState.selected?.version === version) ? monthState : null;

  const emptyScope = current?.report?.conflicts.some(item => item.code === "EMPTY_ROSTER_SCOPE");

  const read = useCallback(async (selectedMonth: string, selectedMode: RosterMode, selectedVersion?: number) => {
    await startWorkspace();
    const query = new URLSearchParams({ month: selectedMonth, mode: selectedMode });
    if (selectedMode === "published" && selectedVersion) query.set("version", String(selectedVersion));
    const [roster, config] = await Promise.all([
      workspaceApi<RosterView>("?" + query),
      workspaceApi<WorkspaceConfig>("?resource=config"),
    ]);
    return { roster, config };
  }, []);
  useEffect(() => {
    let active = true;
    read(month, mode, version).then(({ roster, config }) => {
      if (!active) return;
      setView(roster); setConfiguration(config); setLoadError(null);
    }).catch(err => { if (active) setLoadError(asRequestError(err)); });
    return () => { active = false; };
  }, [month, mode, version, read, refreshKey]);

  async function reload(selected = month, perspective = mode, selection = version) {
    const { roster, config } = await read(selected, perspective, selection);
    setView(roster); setConfiguration(config);
  }

  async function generate() {
    if (!current || mode !== "draft") return;
    setBusy(true); setError(null); setMessage(null);
    try {
      const result = await workspaceApi<{ run: RunSummary; report: { conflicts: Conflict[] } }>("", { op: "generate", binding: binding(current) });
      await reload();
      if (result.report.conflicts.some(item => item.code === "EMPTY_ROSTER_SCOPE")) {
        setMessage({ text: "There is no staff or coverage to schedule for this month.", tone: "warn" });
      } else if (result.run.outcome === "INCOMPLETE_CONTEXT") {
        setMessage({
          text: "Draft generated with incomplete boundary context. Publish the prior month or add known boundary statuses in Settings before publishing.",
          tone: "warn",
        });
      } else {
        setMessage({ text: "Draft generated and validated.", tone: "ok" });
      }
    } catch (err) { setError(asRequestError(err)); }
    finally { setBusy(false); }
  }

  async function saveMaster(change: unknown) {
    if (!configuration) return undefined;
    const saved = await workspaceApi<{ revision: number; id?: string }>("", { op: "master", revision: configuration.revision, change });
    await reload();
    return saved.id;
  }

  async function previewCalendar(change: object) {
    if (!current?.baseRunId) throw new Error("Generate a roster before previewing a calendar change.");
    return workspaceApi<ChangePreview>("", { op: "preview", binding: binding(current), change, suggestBackups: false });
  }

  async function saveEdit(change: Change) {
    if (!current) return;
    await workspaceApi("", { op: "commit", binding: binding(current), change });
    await reload();
  }

  async function publish() {
    if (!current?.canPublish) return;
    setBusy(true); setError(null); setMessage(null);
    try {
      await workspaceApi("", { op: "publish", binding: binding(current) });
      await reload();
      setMessage({ text: "Roster published. Its snapshot is now preserved.", tone: "ok" });
    } catch (err) { setError(asRequestError(err)); }
    finally { setBusy(false); }
  }

  function selectMode(next: RosterMode) {
    setMode(next); setVersion(undefined); setPreview(null); setMessage(null); setError(null);
  }

  function startPreview(target: ChangeTarget = {}) {
    if (mode === "draft") setPreview(previous => ({ key: (previous?.key ?? 0) + 1, target }));
  }

  async function executePreview(base: RosterBase, change: Change, selections?: BackupSelection[]) {
    return workspaceApi<ChangePreview>("", { op: "preview", binding: base, change, selections });
  }

  async function savePreview(base: RosterBase, change: Change, selections: BackupSelection[]) {
    await workspaceApi("", { op: "commit", binding: base, change, selections });
    await reload(base.month, "draft", undefined);
    setPreview(null);
    setMessage({ text: selections.length ? "Change and selected backups saved to a new draft." : "Change recorded in a new draft.", tone: "ok" });
  }

  async function reset() {
    if (!configuration) return;
    await workspaceApi("", { op: "reset", revision: configuration.revision });
    setMonth(defaultMonth);
    selectMode("draft");
    await reload(defaultMonth, "draft", undefined);
  }

  return <div className="workspace-shell">
    <aside className="app-sidebar">
      <div className="brand-mark"><span className="brand-symbol"><Icon name="calendar" size={22}/></span><strong>SmartRoster</strong></div>
      <nav aria-label="Main navigation">{destinations.map(item => <button key={item.name}
        aria-current={page === item.name ? "page" : undefined} onClick={() => { setPage(item.name); setMessage(null); setError(null); setPreview(null); }}>
        <Icon name={item.icon} size={19}/>{item.name}
      </button>)}</nav>
      <div className="sidebar-foot"><span className="sidebar-dot"/>Demo workspace</div>
    </aside>
    <main className="workspace-main">
      <header className="topbar"><span>{page === "Roster" ? "Operations / Roster" : "Workspace / " + page}</span>
        {configuration && <span className="workspace-date"><Icon name="calendar" size={16}/> As of {humanDate(configuration.asOfDate)}</span>}
      </header>
      <div className="workspace-content">
        <ErrorNotice error={loadError ?? error} onReload={() => {
          setLoadError(null); setError(null); refresh(key => key + 1);
        }}/>
        {page === "Roster" ? <>
          <div className="page-heading">
            <div><h1>Monthly roster</h1><p>Plan employee schedules and check coverage by client and process.</p></div>
            <div className="toolbar-actions">
              <label className="compact-field"><span>Planning month</span><input type="month" aria-label="Planning month" value={month}
                onChange={event => { if (event.target.value) { setMonth(event.target.value); selectMode("draft"); } }}/></label>
              {mode === "draft" && <>
                <button className="button secondary" disabled={!current || busy} onClick={() => { void generate(); }}>
                  <Icon name="bolt" size={17}/>{current?.baseRunId ? "Generate revision" : "Generate roster"}
                </button>
                {current?.plan && <button className="button secondary" disabled={busy} onClick={() => startPreview()}>Preview a change</button>}
                {current?.draft && <button className="button primary" disabled={!current.canPublish || busy} onClick={() => { void publish(); }}>
                  <Icon name="check" size={16}/>Publish draft</button>}
              </>}
            </div>
          </div>
          {message && (message.tone === "warn" ?
            <div className="error-notice" role="status"><strong>{message.text}</strong></div> :
            <div className="flash" role="status"><Icon name="check" size={18}/>{message.text}</div>)}
          {monthState?.published && <div className="panel mode-bar">
            <div className="segmented" aria-label="Roster state">
              <button aria-pressed={mode === "draft"} onClick={() => selectMode("draft")}>Draft</button>
              <button aria-pressed={mode === "live"} onClick={() => selectMode("live")}>Live operations</button>
              <button aria-pressed={mode === "published"} onClick={() => selectMode("published")}>Published snapshot</button>
            </div>
            {mode === "published" ? <label className="compact-field">Published version
              <select aria-label="Published version" value={version ?? ""} onChange={event => {
                setVersion(event.target.value ? Number(event.target.value) : undefined);
              }}>
                <option value="">Latest published</option>
                {monthState.publishedVersions.map(run => <option key={run.id} value={run.version}>Version {run.version}</option>)}
              </select></label> : <p className="muted">{mode === "live" ? "Published assignments checked against current availability and client rules." :
                !monthState.draft ? "Create a revision to update the current published roster." : "Review your draft before publishing."}</p>}
          </div>}
          {!current ? !loadError && <div className="panel empty-state" role="status">Loading roster…</div> : <>
            {current.plan && current.report ? <>
              <RosterSummary view={current}/>
              {mode === "draft" && current.draft && !current.canPublish && !emptyScope && <p className="publish-hint">
                {current.selected?.outcome === "INCOMPLETE_CONTEXT"
                  ? "Boundary context is incomplete: staffing coverage is computed, but prior-month schedules or known boundary statuses are required before publishing. Publish the prior month or record known statuses under Settings → Boundary context."
                  : current.report.publishable ? "Generate or save a current revision before publishing." : "Resolve mandatory conflicts before publishing."}
              </p>}
              {mode === "draft" && preview && <ChangePanel key={preview.key} view={current} target={preview.target} onPreview={executePreview}
                onCommit={savePreview} onReload={reload} onClose={() => setPreview(null)}/>}
              {emptyScope ? <div className="panel empty-state">
                <h2>No active roster scope</h2>
                <p>Choose an operating month or check effective employment and client dates.</p>
              </div> : <RosterGrid key={month} view={current} onEdit={saveEdit} onChangeRequest={mode === "draft" ? startPreview : undefined}/>}
              <ConflictPanel view={current}/>
            </> : <div className="panel empty-state">
              <span className="empty-icon"><Icon name="calendar" size={29}/></span>
              <h2>No roster for this month</h2>
              <p>Generate a draft from the workspace’s employees, allocations and operating rules.</p>
              <p>{current.config.employees.length} employees · {current.config.brands.length} brands · {current.config.pods.length} pods</p>
            </div>}
          </>}
        </> : <>
          <div className="page-heading">
            <div><h1>{page === "Team" ? "Team configuration" : page === "Clients" ? "Client operations" : "Workspace settings"}</h1>
              <p>{page === "Team" ? "Manage employees, pod leads and availability." : page === "Clients" ?
                "Set process coverage, operating calendars and employee authorizations." : "Manage holidays, verified boundary statuses and group rules."}</p>
            </div>
          </div>
          {configuration ? <MasterData key={page} page={page} data={configuration} onSave={saveMaster}
            onPreviewCalendar={current?.baseRunId ? previewCalendar : undefined} onReset={reset}/> :
            !loadError && <div className="panel empty-state" role="status">Loading configuration…</div>}
        </>}
      </div>
    </main>
  </div>;
}

function RosterSummary({ view }: { view: RosterView }) {
  const metrics = view.report!.metrics;
  const errors = view.report!.conflicts.filter(item => item.severity === "ERROR").length;
  const percent = metrics.headcountFulfillment === null ? "N/A" : new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 })
    .format(metrics.headcountFulfillment);
  return <section className="summary-grid" aria-label="Coverage summary">
    <div className="panel metric"><span>Staffing fulfilled</span><strong data-testid="staffing-fulfilled">{percent}</strong>
      <small>{metrics.fulfilledHeadcount.toLocaleString()} of {metrics.requiredHeadcount.toLocaleString()} required slots</small></div>
    <div className="panel metric"><span>Process days covered</span><strong>{metrics.fullyCoveredProcessDays.toLocaleString()}</strong>
      <small>of {metrics.requiredProcessDays.toLocaleString()} required process days</small></div>
    <div className="panel metric"><span>Open staffing gaps</span><strong data-testid="missing-headcount" className={metrics.missingHeadcount ? "danger-text" : ""}>{metrics.missingHeadcount}</strong>
      <small>{metrics.uncoveredProcessDays} process days below minimum</small></div>
    <div className="panel metric"><span>Roster version</span><strong>{view.selected?.status === "PUBLISHED" ? "Published" : "Draft"} {view.selected?.version}</strong>
      <small className={errors ? "danger-text" : "success-text"}>{errors ? `${errors} mandatory conflicts` : "No mandatory conflicts"}</small></div>
  </section>;
}

const conflictGroupLabels: Record<string, string> = {
  BOUNDARY_CONTEXT_MISSING: "Missing boundary context (prior month or known guard days)",
  PRIMARY_ONLY_SHORTAGE: "Backup coverage relied upon (primary owner off or on leave)",
  BOUNDARY_PROVISIONAL: "Provisional next-month guard reservations",
  PREFERENCE_VIOLATION: "Preferred off-day warnings",
  COVERAGE_GAP: "Staffing coverage gaps",
  STRUCTURAL_INFEASIBILITY: "Impossible staffing requirements",
};

function ConflictItems({ items }: { items: Conflict[] }) {
  const groups = new Map<string, Conflict[]>();
  for (const item of items) {
    const list = groups.get(item.code) ?? [];
    list.push(item);
    groups.set(item.code, list);
  }
  return <div className="conflict-groups">{[...groups.entries()].map(([code, list]) => (
    <details key={code} open={list.length <= 10 && code !== "BOUNDARY_CONTEXT_MISSING"}>
      <summary><strong>{list.length}</strong> · {conflictGroupLabels[code] ?? code.replaceAll("_", " ").toLowerCase()}</summary>
      <ul className="conflict-list">{list.map(item => <li key={item.key}>
        <strong>{item.message}</strong>{item.suggestedActions[0] && <span>{item.suggestedActions[0]}</span>}
      </li>)}</ul>
    </details>
  ))}</div>;
}

function ConflictPanel({ view }: { view: RosterView }) {
  const items = [...(view.report?.conflicts ?? []), ...view.diagnostics];
  const errors = items.filter(item => item.severity === "ERROR");
  const warnings = items.filter(item => item.severity === "WARNING");
  return <section className="panel conflicts-panel" aria-label="Roster conflicts">
    <div className="panel-heading"><h2>Conflicts and warnings</h2>{view.report?.publishable && <span className="validation-pill"><Icon name="check" size={15}/> Validated</span>}</div>
    {errors.length > 0 ? <details open><summary>{errors.length} mandatory conflicts</summary><ConflictItems items={errors}/></details> :
      <p className="muted">No mandatory conflicts for this roster.</p>}
    {warnings.length > 0 && <details><summary>{warnings.length} warnings and preferences</summary><ConflictItems items={warnings}/></details>}
  </section>;
}

"use client";

import { useCallback, useEffect, useState } from "react";
import type { Conflict } from "../engine";
import type { Change, RosterBase, RosterView, WorkspaceConfig } from "../lib/contracts";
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
  const [view, setView] = useState<RosterView | null>(null);
  const [configuration, setConfiguration] = useState<WorkspaceConfig | null>(null);
  const [error, setError] = useState<RequestError | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [refreshKey, refresh] = useState(0);
  const current = view?.month === month ? view : null;

  const read = useCallback(async (selectedMonth: string) => {
    await startWorkspace();
    const [roster, config] = await Promise.all([
      workspaceApi<RosterView>("?month=" + encodeURIComponent(selectedMonth)),
      workspaceApi<WorkspaceConfig>("?resource=config"),
    ]);
    return { roster, config };
  }, []);
  useEffect(() => {
    let active = true;
    read(month).then(({ roster, config }) => {
      if (!active) return;
      setView(roster); setConfiguration(config); setError(null);
    }).catch(err => { if (active) setError(asRequestError(err)); });
    return () => { active = false; };
  }, [month, read, refreshKey]);

  async function reload(selected = month) {
    const { roster, config } = await read(selected);
    setView(roster); setConfiguration(config);
  }

  async function generate() {
    if (!current) return;
    setBusy(true); setError(null); setMessage("");
    try {
      await workspaceApi("", { op: "generate", binding: binding(current) });
      await reload();
      setMessage("Draft generated and validated.");
    } catch (err) { setError(asRequestError(err)); }
    finally { setBusy(false); }
  }

  async function saveMaster(change: unknown) {
    if (!configuration) return;
    await workspaceApi("", { op: "master", revision: configuration.revision, change });
    await reload();
  }

  async function saveEdit(change: Change) {
    if (!current) return;
    await workspaceApi("", { op: "commit", binding: binding(current), change });
    await reload();
  }

  async function reset() {
    if (!configuration) return;
    await workspaceApi("", { op: "reset", revision: configuration.revision });
    setMonth(defaultMonth);
    await reload(defaultMonth);
    setMessage(""); setError(null);
  }

  return <div className="workspace-shell">
    <aside className="app-sidebar">
      <div className="brand-mark"><span className="brand-symbol"><Icon name="calendar" size={22}/></span><strong>SmartRoster</strong></div>
      <nav aria-label="Main navigation">{destinations.map(item => <button key={item.name}
        aria-current={page === item.name ? "page" : undefined} onClick={() => { setPage(item.name); setMessage(""); setError(null); }}>
        <Icon name={item.icon} size={19}/>{item.name}
      </button>)}</nav>
      <div className="sidebar-foot"><span className="sidebar-dot"/>Demo workspace</div>
    </aside>
    <main className="workspace-main">
      <header className="topbar"><span>{page === "Roster" ? "Operations / Roster" : "Workspace / " + page}</span>
        {configuration && <span className="workspace-date"><Icon name="calendar" size={16}/> As of {humanDate(configuration.asOfDate)}</span>}
      </header>
      <div className="workspace-content">
        <ErrorNotice error={error} onReload={() => refresh(key => key + 1)}/>
        {page === "Roster" ? <>
          <div className="page-heading">
            <div><h1>Monthly roster</h1><p>Plan employee schedules and check coverage by client and process.</p></div>
            <div className="toolbar-actions">
              <label className="compact-field"><span>Planning month</span><input type="month" aria-label="Planning month" value={month}
                onChange={event => { if (event.target.value) { setMonth(event.target.value); setMessage(""); } }}/></label>
              <button className="button primary" disabled={!current || busy} onClick={() => { void generate(); }}>
                <Icon name="bolt" size={17}/>{busy ? "Generating…" : current?.baseRunId ? "Generate revision" : "Generate roster"}
              </button>
            </div>
          </div>
          {message && <div className="flash" role="status"><Icon name="check" size={18}/>{message}</div>}
          {!current ? <div className="panel empty-state" role="status">Loading roster…</div> : <>
            {current.plan && current.report ? <>
              <RosterSummary view={current}/>
              <RosterGrid key={month} view={current} onEdit={saveEdit}/>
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
          {configuration ? <MasterData key={page} page={page} data={configuration} onSave={saveMaster} onReset={reset}/> :
            <div className="panel empty-state" role="status">Loading configuration…</div>}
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

function ConflictItems({ items }: { items: Conflict[] }) {
  return <ul className="conflict-list">{items.map(item => <li key={item.key}>
    <strong>{item.message}</strong>{item.suggestedActions[0] && <span>{item.suggestedActions[0]}</span>}
  </li>)}</ul>;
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

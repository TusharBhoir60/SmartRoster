"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { employed, exclusions } from "../engine/availability";
import { activeOn } from "../engine/calendar";
import { keyOf } from "../engine/conflicts";
import { monthDates, weekday } from "../engine/dates";
import type { Configuration, Coverage, RosterEntry } from "../engine";
import type { Change, RosterView } from "../lib/contracts";
import { asRequestError, ErrorNotice, humanDate, Icon } from "./ui";
import type { RequestError } from "./ui";

const views = ["Company", "Pod", "Brand", "Process", "Employee"] as const;
type View = typeof views[number];
type SelectedCell = { kind: "employee"; employeeId: string; date: string } |
  { kind: "coverage"; responsibilityId: string; date: string };

const weekdays = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const availabilityTokens: Record<string, [string, string]> = {
  LEAVE: ["L", "Leave"], COMP_OFF: ["CO", "Comp off"], EMPLOYEE_HOLIDAY: ["H", "Employee holiday"], UNAVAILABLE: ["U", "Unavailable"],
};
function statusTokens(entry: RosterEntry, config: Configuration) {
  const person = config.employees.find(item => item.id === entry.employeeId);
  const events = person ? exclusions(person, entry.date, config.holidays.some(item => item.date === entry.date),
    config.availability.filter(item => item.employeeId === entry.employeeId)) : [];
  const planned = entry.plannedStatus === "WEEKLY_OFF" ? ["WO", "Weekly off"] :
    entry.plannedStatus === "NON_WORKING" ? ["NW", "Nonworking"] : events.length ? null :
      entry.assignments.length ? ["W", "Working"] : ["W", "Idle working day"];
  return [...(planned ? [planned] : []), ...events.map(event => availabilityTokens[event] ?? ["U", event])];
}

const shortDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

function leadForPeriod(view: RosterView, podId: string, dates: string[]): string {
  const periods: { name: string; from: string; to: string }[] = [];
  for (const date of dates) {
    const config = view.historical && date < view.asOfDate ? view.historical : view.config;
    const pod = config.pods.find(row => row.id === podId);
    const lead = pod?.active !== false && config.employees.find(
      person => person.id === pod?.leadEmployeeId && person.podId === podId && employed(person, date));
    const name = lead ? lead.name : "Unassigned";
    const current = periods.at(-1);
    if (current?.name === name) current.to = date;
    else periods.push({ name, from: date, to: date });
  }
  if (periods.length === 1) return periods[0].name;
  const display = (date: string) => shortDate.format(new Date(date + "T00:00:00Z"));
  return periods.map(({ name, from, to }) =>
    name + " (" + display(from) + (to === from ? "" : "–" + display(to)) + ")").join(" · ");
}

export function RosterGrid({ view, onEdit, onChangeRequest }: {
  view: RosterView;
  onEdit: (change: Change) => Promise<void>;
  onChangeRequest?: (cell: SelectedCell) => void;
}) {
  const [perspective, setPerspective] = useState<View>("Company");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<SelectedCell | null>(null);
  const config = view.config;
  const entries = useMemo(() => new Map((view.plan?.entries ?? []).map(row => [keyOf(row.employeeId, row.date), row])), [view.plan]);
  const employeeIds = useMemo(() => new Set((view.plan?.entries ?? []).map(row => row.employeeId)), [view.plan]);
  const coverage = useMemo(() => new Map((view.report?.coverage ?? []).map(item => [keyOf(item.brandProcessId, item.date), item])), [view.report]);
  const responsibilityIds = useMemo(() => new Set((view.report?.coverage ?? []).map(row => row.brandProcessId)), [view.report]);
  const { dates } = monthDates(view.month);
  const options = perspective === "Pod" ? config.pods : perspective === "Brand" ? config.brands :
    perspective === "Process" ? config.processes : perspective === "Employee" ? config.employees.filter(row => employeeIds.has(row.id)) : [];
  const currentFilter = filter || (perspective === "Employee" ? options[0]?.id ?? "" : "");
  const employeeView = perspective === "Company" || perspective === "Pod" || perspective === "Employee";
  const personName = (id: string) => config.employees.find(item => item.id === id)?.name ??
    view.historical?.employees.find(item => item.id === id)?.name ?? id;
  const brandName = (id: string) => config.brands.find(item => item.id === id)?.name ?? id;
  const processName = (id: string) => config.processes.find(item => item.id === id)?.name ?? id;
  const responsibilityName = (id: string) => {
    const item = config.brandProcesses.find(row => row.id === id) ?? view.historical?.brandProcesses.find(row => row.id === id);
    return item ? brandName(item.brandId) + " · " + processName(item.processId) : id;
  };
  const employeeRows = [...new Map([...(view.historical?.employees ?? []), ...config.employees].map(row => [row.id, row])).values()]
    .filter(row => employeeIds.has(row.id) && (perspective === "Pod" && currentFilter ? row.podId === currentFilter :
      perspective === "Employee" ? row.id === currentFilter : true))
    .sort((a, b) => perspective === "Pod" ? a.podId.localeCompare(b.podId) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name));
  const coverageRows = [...new Map([...(view.historical?.brandProcesses ?? []), ...config.brandProcesses].map(row => [row.id, row])).values()]
    .filter(row => responsibilityIds.has(row.id) && (!currentFilter ||
      (perspective === "Brand" ? row.brandId === currentFilter : row.processId === currentFilter)))
    .sort((a, b) => (perspective === "Brand" ? brandName(a.brandId).localeCompare(brandName(b.brandId)) || processName(a.processId).localeCompare(processName(b.processId)) :
      processName(a.processId).localeCompare(processName(b.processId)) || brandName(a.brandId).localeCompare(brandName(b.brandId))));
  const peopleByResponsibility = useMemo(() => {
    const people = new Map<string, Set<string>>();
    for (const item of view.report?.coverage ?? []) {
      const ids = people.get(item.brandProcessId) ?? new Set<string>();
      item.employees.forEach(id => ids.add(id));
      people.set(item.brandProcessId, ids);
    }
    return people;
  }, [view.report]);
  const currentEntry = selected?.kind === "employee" ? entries.get(keyOf(selected.employeeId, selected.date)) : undefined;
  const currentCoverage = selected?.kind === "coverage" ? coverage.get(keyOf(selected.responsibilityId, selected.date)) : undefined;
  return <section className="panel roster-panel" aria-label="Roster matrix">
    <div className="matrix-toolbar">
      <div className="segmented" aria-label="Roster perspective">
        {views.map(label => <button key={label} aria-pressed={perspective === label} onClick={() => {
          setPerspective(label); setFilter(""); setSelected(null);
        }}>{label}</button>)}
      </div>
      {options.length > 0 && <label className="compact-field"><span>{perspective}</span>
        <select aria-label={perspective + " filter"} value={currentFilter} onChange={event => { setFilter(event.target.value); setSelected(null); }}>
          {perspective !== "Employee" && <option value="">{perspective === "Process" ? "All processes" : `All ${perspective.toLowerCase()}s`}</option>}
          {options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
        </select></label>}
    </div>
    <div className="matrix-scroll" tabIndex={0} aria-label="Scrollable roster calendar">
      <table className="matrix" data-testid="roster-matrix">
        <thead><tr><th scope="col" className="identity">{employeeView ? perspective === "Pod" ? "Pod / Employee" : "Employee" : perspective + " / Coverage"}</th>
          {dates.map(date => <th scope="col" key={date} className={weekday(date) >= 6 ? "weekend" : ""}>
            <span>{weekdays[weekday(date)]}</span><b>{Number(date.slice(-2))}</b>
          </th>)}</tr></thead>
        <tbody>{employeeView ? employeeRows.map((person, index) => {
          const pod = config.pods.find(row => row.id === person.podId);
          const newGroup = perspective === "Pod" && employeeRows[index - 1]?.podId !== person.podId;
          return <EmployeeRows key={person.id} group={newGroup ? `${pod?.name ?? person.podId} · Lead: ${leadForPeriod(view, person.podId, dates)}` : undefined}
            person={person} podName={pod?.name} dates={dates} view={view} entries={entries} select={setSelected} />;
        }) : coverageRows.map((responsibility, index) => {
          const groupId = perspective === "Brand" ? responsibility.brandId : responsibility.processId;
          const previous = coverageRows[index - 1];
          const newGroup = perspective === "Brand" ? previous?.brandId !== groupId : previous?.processId !== groupId;
          const group = perspective === "Brand" ? brandName(groupId) : processName(groupId);
          const rowTitle = perspective === "Brand" ? processName(responsibility.processId) : brandName(responsibility.brandId);
          const staff = [...(peopleByResponsibility.get(responsibility.id) ?? [])].map(personName);
          return <CoverageRows key={responsibility.id} id={responsibility.id} title={rowTitle} group={newGroup ? group : undefined}
            staff={staff} dates={dates} coverage={coverage} select={setSelected} />;
        })}</tbody>
      </table>
      {((employeeView && employeeRows.length === 0) || (!employeeView && coverageRows.length === 0)) &&
        <p className="empty-small">There are no roster rows for this selection.</p>}
    </div>
    <div className="legend">{employeeView ? <>
      <span><b className="tag working">W</b> Working</span><span><b className="tag off">WO</b> Weekly off</span>
      <span><b className="tag leave">L</b> Leave</span><span><b className="tag leave">CO</b> Comp off</span>
      <span><b className="tag leave">H</b> Holiday</span><span><b className="tag off">NW</b> Nonworking</span>
      <span><b className="tag leave">U</b> Unavailable</span>
    </> : <><span><b className="tag working">1/1</b> Assigned / Required</span><span><b className="tag gap">0/1</b> Gap</span>
      <span><b className="tag off">Closed</b> Not operating</span><span><b className="tag off">0 min</b> Operating without a minimum</span></>}</div>
    {selected && (currentEntry || currentCoverage) && <CellDetails key={keyOf(selected.kind, selected.date,
      selected.kind === "employee" ? selected.employeeId : selected.responsibilityId)} entry={currentEntry} coverage={currentCoverage}
      view={view} personName={personName} responsibilityName={responsibilityName} onClose={() => setSelected(null)} onEdit={onEdit}
      onChangeRequest={onChangeRequest ? () => onChangeRequest(selected) : undefined} />}
  </section>;
}

function EmployeeRows({ group, person, podName, dates, view, entries, select }: {
  group?: string; person: Configuration["employees"][number]; podName?: string; dates: string[];
  view: RosterView; entries: Map<string, RosterEntry>; select: (value: SelectedCell) => void;
}) {
  return <>
    {group && <tr className="matrix-group"><th colSpan={dates.length + 1} scope="rowgroup">{group}</th></tr>}
    <tr>
      <th scope="row" className="identity"><strong>{person.name}</strong><span>{person.id.length <= 7 ? person.id + " · " : ""}{podName ?? "Unassigned"}</span></th>
      {dates.map(date => {
        const row = entries.get(keyOf(person.id, date));
        if (!row) return <td key={date} className="outside">—</td>;
        const effective = view.historical && date < view.asOfDate ? view.historical : view.config;
        const marks = statusTokens(row, effective);
        const variant = marks.some(([code]) => ["L", "CO", "H", "U"].includes(code)) ? "leave" :
          row.plannedStatus === "WORKING" ? row.assignments.length ? "working" : "idle" : "off";
        return <td key={date} className={weekday(date) >= 6 ? "weekend" : ""}>
          <button className={"cell " + variant} data-testid={`employee-${person.id}-${date}`}
            aria-label={`${person.name}, ${humanDate(date)}: ${marks.map(mark => mark[1]).join(" and ")}`}
            onClick={() => select({ kind: "employee", employeeId: person.id, date })}>
            {marks.map(([code]) => code).join("+")}{row.locked && <span className="cell-lock" aria-hidden="true"> •</span>}
          </button>
        </td>;
      })}
    </tr>
  </>;
}

function CoverageRows({ group, id, title, staff, dates, coverage, select }: {
  group?: string; id: string; title: string; staff: string[]; dates: string[]; coverage: Map<string, Coverage>;
  select: (value: SelectedCell) => void;
}) {
  return <>
    {group && <tr className="matrix-group"><th colSpan={dates.length + 1} scope="rowgroup">{group}</th></tr>}
    <tr><th scope="row" className="identity"><strong>{title}</strong><span title={staff.join(", ")}>{staff.length ? staff.join(", ") : "No valid assigned staff"}</span></th>
      {dates.map(date => {
        const item = coverage.get(keyOf(id, date));
        if (!item) return <td className="outside" key={date}>—</td>;
        const text = item.isOpen ? item.required ? `${item.actual}/${item.required}` : "0 min" : "Closed";
        return <td key={date}><button className={"cell " + (item.deficit ? "gap" : item.required ? "working" : "off")}
          data-testid={`coverage-${id}-${date}`} aria-label={`${title}, ${humanDate(date)}: ${text}${item.deficit ? ", gap " + item.deficit : ""}`}
          onClick={() => select({ kind: "coverage", responsibilityId: id, date })}>{text}</button></td>;
      })}
    </tr>
  </>;
}

function CellDetails({ entry, coverage, view, personName, responsibilityName, onClose, onEdit, onChangeRequest }: {
  entry?: RosterEntry; coverage?: Coverage; view: RosterView; personName: (id: string) => string;
  responsibilityName: (id: string) => string; onClose: () => void; onEdit: (change: Change) => Promise<void>; onChangeRequest?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);
  const [feedback, setFeedback] = useState("");
  const [action, setAction] = useState("add");
  const details = useRef<HTMLDivElement>(null);
  useEffect(() => {
    details.current?.focus({ preventScroll: true });
    details.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const date = (entry ?? coverage)!.date;
  const employeeId = entry?.employeeId;
  const allowed = view.mode === "draft" && date >= view.asOfDate;
  const config = view.historical && date < view.asOfDate ? view.historical : view.config;
  const allocationById = new Map(config.allocations.map(item => [item.id, item]));
  const matching = view.report?.conflicts.filter(item => item.date === date && (entry ? item.employeeId === employeeId : item.brandProcessId === coverage?.brandProcessId)) ?? [];
  const addOptions = config.allocations.filter(item => item.employeeId === employeeId && item.type === "BACKUP" &&
    activeOn(date, item) && !entry?.assignments.some(work => work.brandProcessId === item.brandProcessId));
  async function save(form: FormData) {
    if (!entry) return;
    const picked = String(form.get("duty") ?? "");
    const chosenDate = String(form.get("off-date") ?? "");
    const reason = String(form.get("reason") ?? "").trim();
    const change: Change = action === "swap" ? { type: "OFF_SWAP", employeeId: entry.employeeId, from: entry.plannedStatus === "WEEKLY_OFF" ? date : chosenDate,
      to: entry.plannedStatus === "WEEKLY_OFF" ? chosenDate : date } :
      action === "unlock" ? { type: "UNLOCK", employeeId: entry.employeeId, date, brandProcessId: picked || undefined } :
      action === "remove" ? { type: "REMOVE_ASSIGNMENT", employeeId: entry.employeeId, date, brandProcessId: picked, reason: reason || undefined } :
      { type: "ASSIGN_BACKUP", selection: { employeeId: entry.employeeId, date, brandProcessId: picked } };
    setBusy(true); setError(null); setFeedback("");
    try { await onEdit(change); setFeedback("Draft edit saved."); }
    catch (err) { setError(asRequestError(err)); }
    finally { setBusy(false); }
  }
  return <div className="cell-details" role="region" aria-label="Roster cell details" ref={details} tabIndex={-1}>
    <div className="panel-heading"><div><p className="eyebrow">{humanDate(date)}</p>
      <h3>{entry ? personName(entry.employeeId) : responsibilityName(coverage!.brandProcessId)}</h3></div>
      <button type="button" className="icon-button" onClick={onClose} aria-label="Close cell details"><Icon name="close" size={18}/></button>
    </div>
    {entry && <>
      <p>{statusTokens(entry, config).map(mark => mark[1]).join(" · ")}{entry.locked ? " · Status locked" : ""}.
        {" "}Scheduled workload {entry.assignments.reduce((sum, item) => sum + item.cost, 0)} / {config.employees.find(row => row.id === employeeId)?.dailyCapacity ?? "—"} units.</p>
      {entry.assignments.length > 0 ? <ul className="details-list">{entry.assignments.map(item => {
        const allocation = allocationById.get(item.allocationId);
        const valid = view.report?.coverage.find(row => row.date === date && row.brandProcessId === item.brandProcessId)?.employees.includes(entry.employeeId);
        const timer = (value: number) => `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
        return <li key={item.brandProcessId}><strong>{responsibilityName(item.brandProcessId)}</strong>
          <span>{item.source === "PRIMARY" ? "Primary" : "Backup"} · {item.cost} units{item.locked ? " · Locked" : ""}
            {allocation?.exclusiveStartMinute != null && allocation.exclusiveEndMinute != null ? " · " + timer(allocation.exclusiveStartMinute) + "–" + timer(allocation.exclusiveEndMinute) : ""}
            {allocation?.incompatibilityGroup ? " · Group " + allocation.incompatibilityGroup : ""}{valid ? "" : " · Invalid coverage"}</span></li>;
      })}</ul> : <p className="muted">No assignments on this day.</p>}
    </>}
    {coverage && <p>{coverage.isOpen ? <>{coverage.actual} validated staff / {coverage.required} required.
      {" "}{coverage.employees.length ? coverage.employees.map(personName).join(", ") : "Nobody is assigned with valid coverage."}</> : "This responsibility is closed."}</p>}
    {matching.length > 0 && <ul className="cell-errors">{matching.map(item => <li key={item.key}>{item.message}</li>)}</ul>}
    {allowed && onChangeRequest && <button className="button secondary" onClick={onChangeRequest}>{entry ? "Preview availability change" : "Preview requirement change"}</button>}
    {allowed && entry && <form className="inline-form" action={save} aria-label="Edit roster day">
      <label>Edit roster day<select value={action} onChange={event => setAction(event.target.value)}>
        <option value="add">Add authorized backup</option><option value="remove">Remove assignment</option>
        <option value="swap">Move flexible weekly off</option><option value="unlock">Unlock future draft item</option>
      </select></label>
      {action === "swap" ? <label>Other date in the same week<input type="date" name="off-date" required min={view.asOfDate} />
        <small className="muted">Moves an unlocked flexible off to another working day in the same week while preserving weekly-off entitlements and streak limits. Fixed offs are managed in Team → Employees.</small>
      </label> :
        <label>Responsibility<select name="duty" aria-label="Assignment responsibility" required={action !== "unlock"}>
          <option value="">{action === "unlock" ? "Daily status" : "Select a responsibility"}</option>
          {(action === "add" ? addOptions : entry.assignments.filter(item => action !== "unlock" || item.locked)).map(item =>
            <option key={item.brandProcessId} value={item.brandProcessId}>{responsibilityName(item.brandProcessId)}</option>)}
        </select></label>}
      {action === "remove" && <label>Primary release reason<input name="reason" placeholder="Required for a primary duty" maxLength={1000} /></label>}
      <button className="button primary" type="submit" disabled={busy}>Save roster edit</button>
    </form>}
    <ErrorNotice error={error} />
    {feedback && <p role="status" className="success-text">{feedback}</p>}
  </div>;
}

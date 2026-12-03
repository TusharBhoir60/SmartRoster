"use client";

import { useEffect, useRef, useState } from "react";
import { addDays } from "../engine/dates";
import type { BackupSelection, Conflict } from "../engine";
import type { BackupReview, Change, ChangePreview, RosterBase, RosterView } from "../lib/contracts";
import { asRequestError, ErrorNotice, humanDate, Icon } from "./ui";
import type { RequestError } from "./ui";

export type ChangeTarget = { kind?: "employee" | "coverage"; employeeId?: string; responsibilityId?: string; date?: string };
type Reviewed = { change: Change; report: ChangePreview; selected: BackupSelection[]; selectionReview: BackupReview | null };
const blockReasons: Record<string, string> = {
  CLOSED: "responsibility closed", NO_ACTIVE_BACKUP: "no active backup authorization", NOT_WORKING: "not available to work",
  LOCKED: "historical work locked", DUPLICATE: "already assigned", CAPACITY: "insufficient workload capacity",
  SHIFT: "shift or group conflict", INVALID_WORK: "missing or conflicting work", EXISTING_CONFLICT: "existing roster conflict",
};
const selectionKey = (selection: BackupSelection) => JSON.stringify([selection.date, selection.brandProcessId, selection.employeeId]);
const display = (item?: { actual: number; required: number; isOpen: boolean }) => !item ? "—" :
  item.isOpen ? item.actual + "/" + item.required : "Closed";

export function ChangePanel({ view, target, onPreview, onCommit, onReload, onClose }: {
  view: RosterView;
  target: ChangeTarget;
  onPreview: (binding: RosterBase, change: Change, selections?: BackupSelection[]) => Promise<ChangePreview>;
  onCommit: (binding: RosterBase, change: Change, selections: BackupSelection[]) => Promise<void>;
  onReload: () => Promise<void>;
  onClose: () => void;
}) {
  const [kind, setKind] = useState(target.kind === "coverage" ? "coverage" : "availability");
  const config = view.config;
  const defaultDay = target.date ?? (view.asOfDate.startsWith(view.month + "-") ? view.asOfDate : view.month + "-01");
  const [date, setDate] = useState(defaultDay);
  const [end, setEnd] = useState(addDays(defaultDay, 1));
  const defaultDuty = config.brandProcesses.find(row => row.id === target.responsibilityId);
  const [brand, setBrand] = useState(defaultDuty?.brandId ?? "");
  const [responsibility, setResponsibility] = useState(defaultDuty?.id ?? "");
  const [reviewed, setReviewed] = useState<Reviewed | null>(null);
  const [error, setError] = useState<RequestError | null>(null);
  const [working, setWorking] = useState(false);
  const [hasLockWarning, showLockWarning] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const result = useRef<HTMLElement>(null);
  const selectionRequest = useRef(0);
  const stale = error?.code === "STALE_REVISION" || Boolean(reviewed &&
    (reviewed.report.binding.revision !== view.revision || reviewed.report.binding.baseRunId !== view.baseRunId));
  const employee = (id: string) => config.employees.find(row => row.id === id)?.name ?? id;
  const label = (id: string) => {
    const item = config.brandProcesses.find(row => row.id === id);
    if (!item) return id;
    const name = config.brands.find(row => row.id === item.brandId)?.name ?? item.brandId;
    const process = config.processes.find(row => row.id === item.processId)?.name ?? item.processId;
    return name + " · " + process;
  };
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const reviewedReport = reviewed?.report;
  useEffect(() => {
    if (reviewedReport) result.current?.focus({ preventScroll: true });
  }, [reviewedReport]);

  function clearReview() {
    selectionRequest.current++;
    setReviewed(null);
    setError(current => current?.code === "STALE_REVISION" ? current : null);
  }

  async function preview(form: FormData) {
    const employeeId = String(form.get("employee") ?? "");
    const staff = String(form.get("minimum") ?? "");
    const mode = String(form.get("isOpen") ?? "");
    const note = String(form.get("note") ?? "").trim();
    const change: Change = kind === "availability" ? {
      type: "AVAILABILITY",
      event: { id: "new", employeeId, startDate: date, endDateExclusive: end, active: true,
        type: String(form.get("availabilityType")) as "LEAVE" | "COMP_OFF" | "EMPLOYEE_HOLIDAY" | "UNAVAILABLE", note: note || undefined },
      acknowledgeLocks: form.has("acknowledge"),
    } : { type: "COVERAGE_OVERRIDE", override: { date, brandId: brand, brandProcessId: responsibility || undefined,
      isOpen: mode === "true" ? true : mode === "false" ? false : undefined, minimum: staff ? Number(staff) : undefined } };
    if (change.type === "COVERAGE_OVERRIDE" && change.override.isOpen === undefined && change.override.minimum === undefined) {
      setError(asRequestError(new Error("Set an operating status or a staffing minimum.")));
      return;
    }
    selectionRequest.current++;
    setWorking(true); setError(null); setReviewed(null);
    try {
      const report = await onPreview({ month: view.month, revision: view.revision, baseRunId: view.baseRunId }, change);
      showLockWarning(report.requiresLockAcknowledgement);
      setReviewed({ change, report, selected: report.suggestedSelections, selectionReview: report.selectionReview });
    } catch (err) { setError(asRequestError(err)); }
    finally { setWorking(false); }
  }

  async function checkSelection(selection: BackupSelection, checked: boolean) {
    if (!reviewed || stale) return;
    const request = ++selectionRequest.current;
    const selected = checked ? [...reviewed.selected, selection] :
      reviewed.selected.filter(item => selectionKey(item) !== selectionKey(selection));
    setReviewed({ ...reviewed, selected, selectionReview: null });
    setError(null);
    try {
      const response = await onPreview(reviewed.report.binding, reviewed.change, selected);
      if (request === selectionRequest.current) {
        setReviewed({ ...reviewed, selected, selectionReview: response.selectionReview });
      }
    } catch (err) {
      if (request === selectionRequest.current) setError(asRequestError(err));
    }
  }

  async function commit(withBackups: boolean) {
    if (!reviewed || stale || (withBackups && !reviewed.selectionReview?.accepted)) return;
    selectionRequest.current++;
    setWorking(true); setError(null);
    try {
      await onCommit(reviewed.report.binding, reviewed.change, withBackups ? reviewed.selected : []);
    } catch (err) { setError(asRequestError(err)); }
    finally { setWorking(false); }
  }

  async function reload() {
    setWorking(true);
    try { await onReload(); selectionRequest.current++; setReviewed(null); setError(null); }
    catch (err) { setError(asRequestError(err)); }
    finally { setWorking(false); }
  }

  return <section className="panel change-panel" aria-label="Change preview">
    <div className="panel-heading">
      <div><h2 tabIndex={-1} ref={heading}>Preview a roster change</h2>
        <p className="muted">Review affected duties and coverage before recording a change.</p></div>
      <button className="icon-button" aria-label="Close change preview" type="button" onClick={onClose}><Icon name="close" size={18}/></button>
    </div>
    <form aria-label="Propose change" className="change-form" onChange={clearReview} onSubmit={event => {
      event.preventDefault();
      void preview(new FormData(event.currentTarget));
    }}>
      <fieldset disabled={working} className="field-grid">
        <label>Change type<select aria-label="Change type" value={kind} onChange={event => { setKind(event.target.value); showLockWarning(false); }}>
          <option value="availability">Employee availability</option><option value="coverage">Client coverage requirement</option>
        </select></label>
        {kind === "availability" ? <>
          <label>Employee<select aria-label="Employee" name="employee" defaultValue={target.employeeId ?? ""} required>
            <option value="">Select an employee</option>{config.employees.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select></label>
          <label>Availability type<select aria-label="Availability type" name="availabilityType" defaultValue="LEAVE">
            <option value="LEAVE">Leave</option><option value="COMP_OFF">Comp off</option><option value="EMPLOYEE_HOLIDAY">Employee holiday</option>
            <option value="UNAVAILABLE">Unavailable</option>
          </select></label>
          <label>Starts<input aria-label="Starts" type="date" required value={date} onChange={event => {
            const next = event.target.value;
            if (next) { setDate(next); setEnd(addDays(next, 1)); }
          }}/></label>
          <label>Ends before<input type="date" aria-label="Ends before" required min={addDays(date, 1)} value={end}
            onChange={event => { if (event.target.value) setEnd(event.target.value); }}/></label>
          <label>Note<input name="note" maxLength={1000}/></label>
          {hasLockWarning && <label className="check-field"><input name="acknowledge" type="checkbox"/>
            Acknowledge removal of affected future locked assignments in the new draft</label>}
        </> : <>
          <label>Brand<select aria-label="Brand" required value={brand} onChange={event => { setBrand(event.target.value); setResponsibility(""); }}>
            <option value="">Select a brand</option>{config.brands.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label>Brand process<select aria-label="Brand process" value={responsibility} onChange={event => setResponsibility(event.target.value)}>
            <option value="">All brand processes</option>{config.brandProcesses.filter(item => item.brandId === brand)
              .map(item => <option key={item.id} value={item.id}>{label(item.id)}</option>)}
          </select></label>
          <label>Override date<input aria-label="Override date" type="date" required min={view.asOfDate} value={date}
            onChange={event => { if (event.target.value) setDate(event.target.value); }}/></label>
          <label>Minimum staff<input aria-label="Minimum staff" type="number" name="minimum" min="0" max="500" step="1"/></label>
          <label>Operating status<select aria-label="Operating status" name="isOpen"><option value="">Inherit</option>
            <option value="true">Open</option><option value="false">Closed</option></select></label>
        </>}
      </fieldset>
      <div className="action-buttons"><button className="button primary" type="submit" disabled={working || stale}>
        {working && !reviewed ? "Checking…" : "Preview impact"}</button></div>
    </form>
    {stale && <div className="error-notice" role="alert"><span>This preview is out of date. Reload before saving a change.</span>
      <button className="button secondary" disabled={working} onClick={() => { void reload(); }}>Reload and review</button></div>}
    {!stale && <ErrorNotice error={error}/>}
    {reviewed && <section aria-label="Reviewed impact" className="reviewed-impact" tabIndex={-1} ref={result}>
      <div className="panel-heading"><h3>Reviewed impact</h3><span className={reviewed.report.candidateMetrics.missingHeadcount ? "danger-text" : "success-text"}
        data-testid="preview-missing">{reviewed.report.baselineMetrics.missingHeadcount} → {reviewed.report.candidateMetrics.missingHeadcount} missing slots</span></div>
      {reviewed.report.requiresLockAcknowledgement && <p className="error-notice">
        Affected locked work stays in the draft until you acknowledge its removal. You can record the availability change now.
      </p>}
      {reviewed.report.affectedResponsibilities.length ? <div className="impact-table-wrap">
        <table className="impact-table" aria-label="Affected responsibilities"><thead><tr><th>Date</th><th>Responsibility</th>
          <th>Before</th><th>After</th><th>Employees affected</th></tr></thead>
          <tbody>{reviewed.report.affectedResponsibilities.map(item => <tr key={JSON.stringify([item.date, item.brandProcessId])}>
            <td>{humanDate(item.date)}</td><th scope="row">{label(item.brandProcessId)}</th><td>{display(item.before)}</td>
            <td className={item.after?.deficit ? "danger-text" : ""}>{display(item.after)}</td><td>{item.employeeIds.map(employee).join(", ") || "—"}</td>
          </tr>)}</tbody></table>
      </div> : <p className="muted">No scheduled responsibilities changed.</p>}
      <ImpactConflicts report={reviewed.report}/>
      {reviewed.report.search?.limited && <p role="status">Recommendation limit reached. Coverage counts include every affected duty. Narrow the date range to review more backup options.</p>}
      {reviewed.report.backups.length > 0 && <div className="backup-options">
        <h3>Authorized backup options</h3>
        {reviewed.report.backups.map(item => <fieldset key={JSON.stringify(item.gap)} className="backup-option">
          <legend>{label(item.gap.brandProcessId)} · {humanDate(item.gap.date)}</legend>
          {item.candidates.length ? item.candidates.map(candidate => {
            const selection = { ...item.gap, employeeId: candidate.employeeId };
            const key = selectionKey(selection);
            const chosen = reviewed.selected.some(row => selectionKey(row) === key);
            return <label key={key} className="check-field backup-choice">
              <input type="checkbox" aria-label={employee(candidate.employeeId) + " for " + label(item.gap.brandProcessId)}
                checked={chosen} disabled={working || stale || reviewed.report.requiresLockAcknowledgement}
                onChange={event => { void checkSelection(selection, event.target.checked); }}/>
              <span><strong>{employee(candidate.employeeId)}</strong><small>{candidate.reasons.join(" ")}</small></span>
            </label>;
          }) : <p className="muted">{reviewed.report.search?.limited ? "No backup recommended in the checked options." : "No safe backup. Review authorized staffing for this responsibility."}</p>}
          {item.blocked.length > 0 && <small className="muted">{item.blocked.map(row =>
            row.count + " " + (blockReasons[row.reason] ?? row.reason.toLowerCase())).join(" · ")}</small>}
        </fieldset>)}
      </div>}
      {reviewed.selected.length > 0 && !stale && <div aria-live="polite" aria-atomic="true">
        {!reviewed.selectionReview ? (!error && <p>Checking selected backups…</p>) : reviewed.selectionReview.accepted ? (
          <p data-testid="reviewed-backup-missing">
            {reviewed.selectionReview.metrics.missingHeadcount} missing {reviewed.selectionReview.metrics.missingHeadcount === 1 ? "slot" : "slots"} after selected backups
          </p>
        ) : <ul className="cell-errors">
          {reviewed.selectionReview.conflicts.map(item => <li key={item.key}>{item.message}</li>)}
        </ul>}
      </div>}
      <div className="action-buttons">
        <button className="button secondary" disabled={working || stale} onClick={() => { void commit(false); }}>Record change only</button>
        <button className="button primary" disabled={working || stale || !reviewed.selectionReview?.accepted || reviewed.selected.length === 0}
          onClick={() => { void commit(true); }}>Save change and selected backups</button>
      </div>
    </section>}
  </section>;
}

function ImpactConflicts({ report }: { report: ChangePreview }) {
  const mandatory = (items: Conflict[]) => items.filter(item => item.severity === "ERROR");
  const discovered = mandatory(report.newConflicts);
  const resolved = mandatory(report.resolvedConflicts);
  const persistent = report.persistentConflicts.filter(item => item.after.severity === "ERROR");
  if (!discovered.length && !resolved.length && !persistent.length) return null;
  return <details className="impact-conflicts"><summary>
    {discovered.length} new, {resolved.length} resolved, {persistent.length} persistent mandatory conflicts
  </summary><ul className="conflict-list">
    {discovered.map(item => <li key={item.key}>New · {item.message}</li>)}
    {resolved.map(item => <li key={item.key}>Resolved · {item.message}</li>)}
    {persistent.map(item => <li key={item.after.key}>{item.change.toLowerCase()} · {item.after.message}</li>)}
  </ul></details>;
}

"use client";

import { useId, useState } from "react";
import type { Configuration, Guard } from "../engine";
import type { ChangePreview, MasterChange, WorkspaceConfig } from "../lib/contracts";
import { asRequestError, ErrorNotice } from "./ui";
import type { RequestError } from "./ui";

export type SetupPage = "Team" | "Clients" | "Settings";
type Kind = MasterChange["kind"];
type Value = Record<string, unknown>;
type Option = { id: string; name: string };
type Field = {
  key: string; label: string; type?: "date" | "int" | "checkbox" | "select" | "weekdays" | "minimums" | "time" | "pairs";
  required?: boolean; min?: number; max?: number; options?: Option[]; help?: string; readOnly?: boolean;
};
const tabs: Record<SetupPage, { id: Kind; name: string; singular: string }[]> = {
  Team: [{ id: "employee", name: "Employees", singular: "employee" }, { id: "pod", name: "Pods", singular: "pod" },
    { id: "availability", name: "Availability", singular: "availability event" }],
  Clients: [{ id: "brand", name: "Brands", singular: "brand" }, { id: "process", name: "Processes", singular: "process" },
    { id: "responsibility", name: "Brand processes", singular: "brand process" }, { id: "allocation", name: "Allocations", singular: "allocation" },
    { id: "rule", name: "Process rules", singular: "process rule" }, { id: "override", name: "Date overrides", singular: "date override" }],
  Settings: [{ id: "holiday", name: "Holidays", singular: "holiday" }, { id: "guard", name: "Boundary context", singular: "boundary status" },
    { id: "groups", name: "Incompatible groups", singular: "group configuration" }],
};
const scopeModes: Option[] = [
  { id: "ALL_DAYS", name: "Every day, including holidays" },
  { id: "EXCEPT_HOLIDAYS", name: "Every day except holidays" },
  { id: "EXCEPT_SUNDAYS_HOLIDAYS", name: "Closed Sundays and holidays" },
];
const eventTypes: Option[] = [
  { id: "LEAVE", name: "Leave" }, { id: "COMP_OFF", name: "Comp off" },
  { id: "EMPLOYEE_HOLIDAY", name: "Employee holiday" }, { id: "UNAVAILABLE", name: "Unavailable" },
];
const daysHelp = "1 = Monday, 7 = Sunday. Separate days with commas.";
const field = (key: string, label: string, options: Omit<Field, "key" | "label"> = {}): Field => ({ key, label, ...options });
const select = (key: string, label: string, options: Option[], required = true) => field(key, label, { type: "select", options, required });
const number = (key: string, label: string, min: number, max: number, required = true) => field(key, label, { type: "int", min, max, required });
const dateField = (key: string, label: string, required = true) => field(key, label, { type: "date", required });
const range = [dateField("validFrom", "Effective from"), dateField("validTo", "Ends before", false)];
const weekdayMinimums = field("weekdayMinimums", "Weekday minimums", {
  type: "minimums", help: "Use day:minimum pairs, for example 2:3, 5:2. Monday is 1.",
});
const pattern = field("openWeekdays", "Operating weekdays", { type: "weekdays", help: daysHelp + " Leave blank for default or enter none." });

function defaults(kind: Kind, asOfDate: string): Value {
  switch (kind) {
    case "employee": return { employmentFrom: asOfDate, dailyCapacity: 100, weeklyOffCount: 1, maxConsecutiveWorkDays: 6, holidaysOff: false };
    case "brand": return { validFrom: asOfDate, mode: "ALL_DAYS", minimum: 1 };
    case "allocation": return { validFrom: asOfDate, type: "PRIMARY", cost: 40 };
    case "responsibility": case "rule": return { validFrom: asOfDate };
    case "pod": case "process": return { active: true };
    case "availability": return { type: "LEAVE", active: true };
    case "guard": return { plannedStatus: "WORKING" };
    default: return {};
  }
}

function labels(config: Configuration) {
  const brand = (id: unknown) => config.brands.find(item => item.id === id)?.name ?? String(id);
  const process = (id: unknown) => config.processes.find(item => item.id === id)?.name ?? String(id);
  const employee = (id: unknown) => config.employees.find(item => item.id === id)?.name ?? String(id);
  const responsibility = (id: unknown) => {
    const item = config.brandProcesses.find(row => row.id === id);
    return item ? brand(item.brandId) + " · " + process(item.processId) + (item.validTo ? " (ended " + item.validTo + ")" : "") : String(id);
  };
  return { brand, process, employee, responsibility };
}

function fields(kind: Kind, config: Configuration, record: Value, brandId: string): Field[] {
  const names = labels(config);
  const activePods = config.pods.filter(pod => pod.active !== false || pod.id === record.podId);
  const duties = config.brandProcesses.map(item => ({ id: item.id, name: names.responsibility(item.id) }));
  const active = field("active", "Active", { type: "checkbox" });
  const name = field("name", "Name", { required: true });
  switch (kind) {
    case "employee": return [name, select("podId", "Pod", activePods), dateField("employmentFrom", "Employment starts"),
      dateField("employmentTo", "Employment ends before", false), number("dailyCapacity", "Daily capacity", 1, 100),
      number("weeklyOffCount", "Designated offs per week", 0, 7), number("maxConsecutiveWorkDays", "Maximum consecutive work days", 1, 14),
      field("fixedOffWeekdays", "Fixed off weekdays", { type: "weekdays", help: daysHelp }),
      field("preferredOffWeekdays", "Preferred off weekdays", { type: "weekdays", help: daysHelp }),
      field("holidaysOff", "Employee has public holidays off", { type: "checkbox" })];
    case "pod": return [name, select("leadEmployeeId", "Pod lead", record.id ?
      config.employees.filter(person => person.podId === record.id) : [], false), active];
    case "process": return [name, active];
    case "brand": return [name, select("mode", "Operating calendar", scopeModes), number("minimum", "Default minimum staff", 0, 500),
      ...range, pattern, weekdayMinimums];
    case "responsibility": return [
      { ...select("brandId", "Brand", config.brands), readOnly: Boolean(record.id) },
      { ...select("processId", "Process", config.processes), readOnly: Boolean(record.id) },
      ...range,
    ];
    case "rule": return [select("brandProcessId", "Brand process", duties), ...range, select("mode", "Operating calendar", scopeModes, false),
      number("minimum", "Minimum staff", 0, 500, false), pattern, weekdayMinimums];
    case "override": return [select("brandId", "Brand", config.brands),
      select("brandProcessId", "Brand process", duties.filter(item => !brandId ||
        config.brandProcesses.find(row => row.id === item.id)?.brandId === brandId), false),
      dateField("date", "Override date"), select("isOpen", "Operating status", [{ id: "true", name: "Open" }, { id: "false", name: "Closed" }], false),
      number("minimum", "Minimum staff", 0, 500, false)];
    case "allocation": return [select("employeeId", "Employee", config.employees), select("brandProcessId", "Brand process", duties),
      select("type", "Authorization", [{ id: "PRIMARY", name: "Primary" }, { id: "BACKUP", name: "Backup" }]),
      number("cost", "Workload units", 1, 100), ...range,
      field("exclusiveStartMinute", "Exclusive start", { type: "time", help: "Local HH:MM" }),
      field("exclusiveEndMinute", "Exclusive end", { type: "time", help: "Local HH:MM, including 24:00" }),
      field("incompatibilityGroup", "Incompatibility group")];
    case "availability": return [select("employeeId", "Employee", config.employees), select("type", "Availability type", eventTypes),
      dateField("startDate", "Starts"), dateField("endDateExclusive", "Ends before"),
      field("active", "Approved / active", { type: "checkbox" }), field("note", "Note")];
    case "holiday": return [dateField("date", "Holiday date"), field("label", "Label", { required: true })];
    case "guard": return [select("employeeId", "Employee", config.employees), dateField("date", "Known work date"),
      select("plannedStatus", "Planned status", [{ id: "WORKING", name: "Working" }, { id: "WEEKLY_OFF", name: "Weekly off" },
        { id: "NON_WORKING", name: "Nonworking" }])];
    case "groups": return [field("pairs", "Incompatible group pairs", { type: "pairs", help: "One pair per line, separated by a comma. Define groups on allocations first." })];
  }
}

function rowsFor(kind: Kind, config: Configuration, guards: Guard[]): Value[] {
  switch (kind) {
    case "employee": return config.employees;
    case "pod": return config.pods;
    case "brand": return config.brands;
    case "process": return config.processes;
    case "responsibility": return config.brandProcesses;
    case "rule": return config.rules;
    case "override": return config.overrides;
    case "allocation": return config.allocations;
    case "availability": return config.availability;
    case "holiday": return config.holidays;
    case "guard": return guards.map(row => ({ ...row }));
    case "groups": return [{ pairs: config.incompatibleGroups }];
  }
}

function rowText(kind: Kind, row: Value, config: Configuration): [string, string] {
  const names = labels(config);
  const text = (value: unknown) => String(value ?? "");
  switch (kind) {
    case "employee": return [text(row.name), (config.pods.find(pod => pod.id === row.podId)?.name ?? "Unassigned") +
      " · " + text(row.dailyCapacity) + " units" + (row.employmentTo ? " · Ends " + text(row.employmentTo) : "")];
    case "pod": return [text(row.name), row.active === false ? "Inactive" : row.leadEmployeeId ? "Lead: " + names.employee(row.leadEmployeeId) : "No lead"];
    case "brand": return [text(row.name), (scopeModes.find(mode => mode.id === row.mode)?.name ?? text(row.mode)) + " · Min " + text(row.minimum)];
    case "process": return [text(row.name), row.active === false ? "Inactive" : "Active"];
    case "responsibility": return [names.responsibility(row.id), text(row.validFrom) + (row.validTo ? " to " + text(row.validTo) : "")];
    case "rule": return [names.responsibility(row.brandProcessId), text(row.validFrom) + (row.minimum != null ? " · Min " + text(row.minimum) : "")];
    case "allocation": return [names.employee(row.employeeId) + " · " + names.responsibility(row.brandProcessId),
      (row.type === "PRIMARY" ? "Primary" : "Backup") + " · " + text(row.cost) + " units" + (row.validTo ? " · Ends " + text(row.validTo) : "")];
    case "availability": return [names.employee(row.employeeId) + " · " + (eventTypes.find(item => item.id === row.type)?.name ?? text(row.type)),
      `${row.startDate} to ${row.endDateExclusive}${row.active ? "" : " · Inactive"}`];
    case "override": return [row.brandProcessId ? names.responsibility(row.brandProcessId) : names.brand(row.brandId),
      text(row.date) + (row.minimum != null ? " · Min " + text(row.minimum) : "") + (row.isOpen != null ? (row.isOpen ? " · Open" : " · Closed") : "")];
    case "holiday": return [text(row.label), text(row.date)];
    case "guard": return [names.employee(row.employeeId), `${row.date} · ${text(row.plannedStatus).replaceAll("_", " ").toLowerCase()}`];
    case "groups": return ["Incompatible groups", Array.isArray(row.pairs) ? `${row.pairs.length} configured pairs` : ""];
  }
}

function recordKey(kind: Kind, row: Value) {
  if (typeof row.id === "string") return row.id;
  if (kind === "holiday") return String(row.date);
  if (kind === "guard") return `${row.employeeId}/${row.date}`;
  if (kind === "override") return `${row.brandProcessId ?? row.brandId}/${row.date}`;
  return kind;
}

function valueText(value: unknown, type: Field["type"]): string {
  if (value == null) return "";
  if (type === "time" && typeof value === "number") return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  if (type === "minimums" && typeof value === "object") return Object.entries(value).map(([day, min]) => day + ":" + min).join(", ");
  if (type === "pairs" && Array.isArray(value)) return value.map(pair => pair.join(", ")).join("\n");
  if (type === "weekdays" && Array.isArray(value)) return value.join(", ");
  return String(value);
}

function readField(form: FormData, spec: Field): unknown {
  const raw = String(form.get(spec.key) ?? "").trim();
  if (spec.type === "checkbox") return form.has(spec.key);
  if (spec.type === "int") return raw ? Number(raw) : undefined;
  if (spec.type === "weekdays") {
    if (raw.toLowerCase() === "none") return [];
    if (!raw && spec.key === "openWeekdays") return undefined;
    return raw ? raw.split(",").map(item => Number(item.trim())) : [];
  }
  if (spec.type === "minimums") {
    if (!raw) return undefined;
    const pairs = raw.split(",").map(value => value.trim().match(/^([1-7])\s*:\s*(\d+)$/));
    if (pairs.some(pair => !pair) || new Set(pairs.map(pair => pair?.[1])).size !== pairs.length) throw new Error("Use each weekday once with a nonnegative minimum.");
    return Object.fromEntries(pairs.map(pair => [pair![1], Number(pair![2])]));
  }
  if (spec.type === "time") {
    if (!raw) return undefined;
    const match = raw.match(/^(\d{1,2}):([0-5]\d)$/);
    if (!match || Number(match[1]) > 24 || (Number(match[1]) === 24 && Number(match[2]) !== 0)) throw new Error("Use a same day time such as 09:00.");
    return Number(match[1]) * 60 + Number(match[2]);
  }
  if (spec.type === "pairs") return raw ? raw.split("\n").map(line => line.split(",").map(item => item.trim())) : [];
  if (spec.key === "isOpen") return raw === "true" ? true : raw === "false" ? false : undefined;
  return raw || undefined;
}

export function MasterData({ page, data, onSave, onPreviewCalendar, onReset }: {
  page: SetupPage; data: WorkspaceConfig; onSave: (change: unknown) => Promise<string | undefined>;
  onPreviewCalendar?: (change: object) => Promise<ChangePreview>; onReset: () => Promise<void>;
}) {
  const [kind, setKind] = useState(tabs[page][0].id);
  const [picked, setPicked] = useState<string | null>(null);
  const [editor, changeEditor] = useState(0);
  const [initialFeedback, setInitialFeedback] = useState("");
  function openRecord(key: string | null, nextFeedback = "") {
    setPicked(key);
    setInitialFeedback(nextFeedback);
    changeEditor(previous => previous + 1);
  }
  const [search, setSearch] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<RequestError | null>(null);
  const section = tabs[page].find(item => item.id === kind)!;
  const rows = rowsFor(kind, data.config, data.knownGuards);
  const selected = rows.find(row => recordKey(kind, row) === picked);
  const visible = rows.filter(row => rowText(kind, row, data.config).join(" ").toLowerCase().includes(search.toLowerCase()));
  return <>
    <section className="panel master-panel">
      <div className="segmented resource-tabs" aria-label="Configuration sections">{tabs[page].map(tab => <button key={tab.id}
        aria-pressed={kind === tab.id} onClick={() => { setKind(tab.id); openRecord(null); setSearch(""); }}>{tab.name}</button>)}</div>
      <div className="master-columns">
        <div className="record-pane">
          <div className="panel-heading"><h2>{section.name}</h2><span className="muted">{rows.length}</span></div>
          <label className="search-field"><span className="sr-only">Filter {section.name.toLowerCase()}</span>
            <input type="search" placeholder={"Filter " + section.name.toLowerCase()} value={search} onChange={event => setSearch(event.target.value)}/></label>
          <div className="record-list">{visible.map(row => {
            const [primary, secondary] = rowText(kind, row, data.config);
            const key = recordKey(kind, row);
            return <button key={key} className="record-row" aria-pressed={key === picked} onClick={() => openRecord(key)}>
              <span><strong>{primary}</strong><small>{secondary}</small></span><span><span className="sr-only">Edit</span><span aria-hidden="true">›</span></span>
            </button>;
          })}{visible.length === 0 && <p className="muted">No matching records.</p>}</div>
          {kind !== "groups" && <button className="button secondary" onClick={() => openRecord(null)}>New {section.singular}</button>}
        </div>
        <RecordForm key={kind + "-" + editor} kind={kind} singular={section.singular}
          selected={kind === "groups" ? rows[0] : selected} data={data} initialFeedback={initialFeedback} onSave={onSave}
          onPreviewCalendar={onPreviewCalendar} onCalendarKeyChange={setPicked}
          onRecordSaved={(nextKey, message) => openRecord(nextKey, message)}/>
      </div>
    </section>
    {page === "Settings" && <section className="panel reset-panel">
      <div><h2>Reset demo workspace</h2><p className="muted">Start over with a fresh copy of the sample data in this browser.</p></div>
      {resetting ? <div className="action-buttons"><button className="button secondary" onClick={() => setResetting(false)}>Cancel</button>
        <button className="button danger" onClick={async () => {
          try { await onReset(); setResetting(false); } catch (error) { setResetError(asRequestError(error)); }
        }}>Confirm reset</button></div> : <button className="button secondary" onClick={() => setResetting(true)}>Reset demo</button>}
      <ErrorNotice error={resetError}/>
    </section>}
  </>;
}

function RecordForm({ kind, singular, selected, data, initialFeedback, onSave, onPreviewCalendar, onCalendarKeyChange, onRecordSaved }: {
  kind: Kind; singular: string; selected?: Value; data: WorkspaceConfig; initialFeedback: string;
  onSave: (change: unknown) => Promise<string | undefined>;
  onPreviewCalendar?: (change: object) => Promise<ChangePreview>; onCalendarKeyChange: (key: string | null) => void;
  onRecordSaved: (nextKey: string | null, message: string) => void;
}) {
  const record = selected ?? defaults(kind, data.asOfDate);
  const [brandId, setBrandId] = useState(String(record.brandId ?? ""));
  const [feedback, setFeedback] = useState(initialFeedback);
  const [error, setError] = useState<RequestError | null>(null);
  const [busy, setBusy] = useState(false);
  const specs = fields(kind, data.config, record, brandId);
  const formId = useId();
  const [calendarReview, setCalendarReview] = useState<ChangePreview | null>(null);
  const calendar = kind === "holiday" || kind === "override";
  const originalDate = kind === "holiday" ? selected?.date : undefined;
  const original = !selected ? undefined : kind === "override" ? {
    brandId: selected.brandId, brandProcessId: selected.brandProcessId, date: selected.date,
  } : kind === "guard" ? { employeeId: selected.employeeId, date: selected.date } : undefined;
  const formValues = (form: FormData) => Object.fromEntries(specs.map(spec => [spec.key, readField(form, spec)]));

  async function previewCalendar(form: HTMLFormElement) {
    if (!onPreviewCalendar || !form.reportValidity()) return;
    setBusy(true); setError(null); setCalendarReview(null);
    try {
      const value = formValues(new FormData(form));
      const proposal = kind === "holiday" ? { type: "HOLIDAY", holiday: value, originalDate } :
        { type: "COVERAGE_OVERRIDE", override: value, original, createOnly: !selected };
      setCalendarReview(await onPreviewCalendar(proposal));
    } catch (err) { setError(asRequestError(err)); }
    finally { setBusy(false); }
  }

  async function save(form: FormData, remove = false) {
    setBusy(true); setError(null); setFeedback(""); setCalendarReview(null);
    try {
      const value = remove ? { ...record } : formValues(form);
      const change = { kind, id: typeof record.id === "string" ? record.id : undefined, original, originalDate,
        record: kind === "groups" ? value.pairs : value, remove: remove || undefined };
      const savedId = await onSave(change);
      if (remove) {
        onRecordSaved(null, "Record removed.");
        return;
      }
      if (!selected && kind !== "groups") {
        const nextKey = savedId ?? (calendar || kind === "guard" ? recordKey(kind, value) : null);
        if (nextKey) {
          onRecordSaved(nextKey, "Record added.");
          return;
        }
      }
      if (selected && (calendar || kind === "guard")) onCalendarKeyChange(recordKey(kind, value));
      setFeedback(selected ? "Changes saved." : "Record added.");
    } catch (err) { setError(asRequestError(err)); }
    finally { setBusy(false); }
  }
  return <div className="record-form-wrap"><form className="record-form" onSubmit={event => {
    event.preventDefault();
    void save(new FormData(event.currentTarget));
  }} onChange={() => setCalendarReview(null)} aria-label={selected ? "Edit " + singular : "Add " + singular}>
    <div><h2>{selected ? "Edit " : "Add "}{singular}</h2>
      {kind === "employee" && selected && <p className="muted">Use an employment end date to stop future scheduling while preserving historical roster snapshots.</p>}
      {kind === "pod" && selected && <p className="muted">Deactivate an empty pod instead of deleting to keep historical roster labels intact.</p>}
      {kind === "brand" && selected && <p className="muted">Use an end date to retire a client brand while keeping published snapshots.</p>}
      {kind === "process" && selected && <p className="muted">Deactivate a process to stop future demand without removing historical records.</p>}
      {kind === "responsibility" && selected && <p className="muted">Brand and process stay fixed on existing responsibilities to preserve historical coverage. Set an end date and add a new responsibility to reassign.</p>}
      {kind === "allocation" && <p className="muted">Use an end date to stop an authorization while keeping its history.</p>}
      {kind === "availability" && selected && <p className="muted">Uncheck Approved / active to cancel an availability event without losing audit history.</p>}
      {kind === "guard" && <p className="muted">Record verified status for dates before a month when no adjacent published roster exists.</p>}
      {kind === "override" && <p className="muted">Choose an operating status, a minimum, or both. Leave the process blank to apply the override to the brand.</p>}
    </div>
    <fieldset className="field-grid" disabled={busy}>
      {specs.map(spec => {
        const text = valueText(record[spec.key], spec.type);
        const helpId = spec.help ? formId + "-" + spec.key : undefined;
        const accessibility = { "aria-label": spec.label, "aria-describedby": helpId };
        return <label key={spec.key} className={spec.type === "checkbox" ? "check-field" : ""}><span>{spec.label}</span>
          {spec.type === "select" ? <>
            <select {...accessibility} name={spec.readOnly ? undefined : spec.key} required={spec.required} defaultValue={text} disabled={spec.readOnly}
              onChange={kind === "override" && spec.key === "brandId" ? event => setBrandId(event.target.value) : undefined}
              key={spec.key === "brandProcessId" && kind === "override" ? brandId : undefined}>
              <option value="">{spec.required ? "Select…" : spec.key === "brandProcessId" ? "All processes on brand" :
                spec.key === "mode" || spec.key === "isOpen" ? "Inherit" : "None"}</option>
              {spec.options?.map(option => <option value={option.id} key={option.id}>{option.name}</option>)}
            </select>
            {spec.readOnly && <input type="hidden" name={spec.key} value={text} />}
          </> : spec.type === "checkbox" ? <input {...accessibility} type="checkbox" name={spec.key} defaultChecked={Boolean(record[spec.key])}/> :
            spec.type === "pairs" ? <textarea {...accessibility} name={spec.key} rows={5} defaultValue={text}/> :
              <input {...accessibility} name={spec.key} type={spec.type === "int" ? "number" : spec.type === "date" ? "date" : "text"}
                required={spec.required} min={spec.min} max={spec.max} defaultValue={text}
                maxLength={spec.key === "note" ? 1000 : 240} />}
          {spec.help && <small id={helpId}>{spec.help}</small>}</label>;
      })}
    </fieldset>
    <div className="action-buttons">
      <button className="button primary" type="submit" disabled={busy}>{selected ? "Save changes" : "Add " + singular}</button>
      {calendar && onPreviewCalendar && <button className="button secondary" type="button" disabled={busy}
        onClick={event => { if (event.currentTarget.form) void previewCalendar(event.currentTarget.form); }}>Preview roster impact</button>}
      {selected && calendar && <button className="button secondary" type="button"
        disabled={busy} onClick={() => { void save(new FormData(), true); }}>Remove {singular}</button>}
    </div>
    {calendarReview && <div role="status" className="muted">
      <p data-testid="calendar-preview-missing">{calendarReview.baselineMetrics.missingHeadcount} → {calendarReview.candidateMetrics.missingHeadcount} missing slots</p>
      <p>{calendarReview.affectedResponsibilities.length} affected process days in {calendarReview.binding.month}.</p>
    </div>}
    {feedback && <p className="success-text" role="status">{feedback}</p>}
    <ErrorNotice error={error}/>
  </form></div>;
}

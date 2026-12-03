import type { ReactNode } from "react";
import type { Conflict } from "../engine";

export class RequestError extends Error {
  constructor(public code: string, message: string, public conflicts: Conflict[] = []) {
    super(message);
  }
}

export async function workspaceApi<T>(query: string, command?: object, signal = command ? undefined : AbortSignal.timeout(40_000)): Promise<T> {
  const response = await fetch("/api/workspace" + query, command ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command), signal,
  } : { cache: "no-store", signal });
  const payload = await response.json().catch(() => null);
  if (signal?.aborted) throw signal.reason;
  if (!response.ok || !payload) throw new RequestError(payload?.code ?? "UNAVAILABLE",
    payload?.message ?? "SmartRoster did not return data. Check the server connection and try again.", payload?.conflicts);
  return payload as T;
}

let starting: Promise<unknown> | undefined;
export function startWorkspace() {
  return starting ??= workspaceApi("", { op: "bootstrap" }, AbortSignal.timeout(40_000)).finally(() => { starting = undefined; });
}

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    calendar: <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18m-13 5h2m4 0h2"/></>,
    team: <><circle cx="9" cy="8" r="3"/><path d="M2 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2m0-15a3 3 0 0 1 0 6m2 3a4 4 0 0 1 4 4v2"/></>,
    clients: <><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18m-11 0v2h4v-2"/></>,
    settings: <><path d="M4 7h16M4 17h16"/><circle cx="8" cy="7" r="2.5" fill="currentColor"/><circle cx="16" cy="17" r="2.5" fill="currentColor"/></>,
    bolt: <path d="m13 2-8 12h6l-1 8 8-12h-6z"/>,
    check: <path d="m5 12 4 4L19 6"/>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    alert: <><path d="m12 3 10 18H2zM12 9v5"/><path d="M12 17v.2"/></>,
    chevron: <path d="m9 6 6 6-6 6"/>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export function ErrorNotice({ error, onReload }: { error: RequestError | null; onReload?: () => void }) {
  if (!error) return null;
  return <div className="error-notice" role="alert">
    <div><strong>{error.message}</strong>
      {error.conflicts.length > 0 && <ul>{error.conflicts.slice(0, 6).map(item => <li key={item.key}>{item.message}</li>)}</ul>}
    </div>
    {onReload && <button className="button secondary" onClick={onReload}>Reload data</button>}
  </div>;
}

export function asRequestError(error: unknown) {
  if (error instanceof Error && error.name === "TimeoutError") {
    return new RequestError("UNAVAILABLE", "SmartRoster took too long to load. Check the server and database, then reload data.");
  }
  if (error instanceof TypeError) {
    return new RequestError("UNAVAILABLE", "Could not reach SmartRoster. Check that the app server is running, then reload data.");
  }
  return error instanceof RequestError ? error : new RequestError("UNAVAILABLE", error instanceof Error ? error.message : "The request failed.");
}

const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const humanDate = (date: string) => dateFormat.format(new Date(date + "T00:00:00Z"));

import type { Conflict } from "../engine";

export type ErrorCode = "INVALID_INPUT" | "STALE_REVISION" | "NOT_FOUND" | "VALIDATION_FAILED" | "RATE_LIMITED" | "FORBIDDEN";

export class ServiceError extends Error {
  constructor(public readonly code: ErrorCode, message: string, public readonly conflicts?: Conflict[]) {
    super(message);
    this.name = "ServiceError";
  }
}

export function invalid(message: string): never {
  throw new ServiceError("INVALID_INPUT", message);
}

export function notFound(): never {
  throw new ServiceError("NOT_FOUND", "The requested workspace or record was not found.");
}

export function stale(): never {
  throw new ServiceError("STALE_REVISION", "The workspace changed. Reload and review the latest roster before trying again.");
}

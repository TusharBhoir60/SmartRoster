import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "../../../generated/prisma/client";
import { changeSchema, masterSchema, modeSchema, month, revision, rosterBaseSchema, selectionSchema } from "../../../lib/contracts";
import { database, MissingDatabaseUrl } from "../../../lib/db";
import { isAllowedWorkspaceRequest } from "../../../lib/origin";
import { commitChange, previewChange } from "../../../services/changes";
import { getConfiguration, updateConfiguration } from "../../../services/configuration";
import { invalid, ServiceError } from "../../../services/errors";
import { generateMonth, getRoster, publishMonth } from "../../../services/roster";
import { createWorkspace, findWorkspace, resetWorkspace, workspaceLifetimeSeconds } from "../../../services/workspace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cookieName = "smartroster_workspace";
const bodyLimit = 64 * 1024;
const dateWindow = z.number().int().min(1).max(2_147_483_647);

const commands = z.discriminatedUnion("op", [
  z.object({ op: z.literal("bootstrap") }).strict(),
  z.object({ op: z.literal("master"), revision, change: masterSchema }).strict(),
  z.object({ op: z.literal("generate"), binding: rosterBaseSchema.strict() }).strict(),
  z.object({ op: z.literal("publish"), binding: rosterBaseSchema.strict() }).strict(),
  z.object({ op: z.literal("preview"), binding: rosterBaseSchema.strict(), change: changeSchema,
    selections: selectionSchema.array().max(200).optional(), suggestBackups: z.boolean().optional() }).strict(),
  z.object({ op: z.literal("commit"), binding: rosterBaseSchema.strict(), change: changeSchema,
    selections: selectionSchema.array().max(200).optional() }).strict(),
  z.object({ op: z.literal("reset"), revision }).strict(),
]);

function respond(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}
function withCookie(token: string) {
  const response = respond({ ok: true });
  response.cookies.set(cookieName, token, { httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", path: "/", maxAge: workspaceLifetimeSeconds });
  return response;
}

function handle(error: unknown) {
  if (error instanceof ServiceError) {
    const status = { INVALID_INPUT: 400, STALE_REVISION: 409, NOT_FOUND: 404,
      VALIDATION_FAILED: 422, RATE_LIMITED: 429, FORBIDDEN: 403 }[error.code];
    return respond({ code: error.code, message: error.message, conflicts: error.conflicts }, status);
  }
  if (process.env.NODE_ENV !== "production") {
    if (error instanceof MissingDatabaseUrl) {
      return respond({ code: "UNAVAILABLE",
        message: "Set DATABASE_URL in the repository’s .env file, run npm run db:migrate, then restart the dev server and reload data." }, 503);
    }
    const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code
      : error instanceof Prisma.PrismaClientInitializationError ? error.errorCode : undefined;
    if (code === "P2021" || code === "P2022" || (error instanceof Prisma.PrismaClientKnownRequestError &&
        code === "P2010" && error.meta?.code === "42883")) {
      return respond({ code: "UNAVAILABLE",
        message: "The database schema is incomplete. Run npm run db:migrate against the app’s database, then reload data." }, 503);
    }
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return respond({ code: "VALIDATION_FAILED", message: "A record with those values already exists." }, 422);
    if (error.code === "P2003" || error.code === "P2025") return respond({ code: "NOT_FOUND", message: "A referenced record was not found in this workspace." }, 404);
    if (["P2000", "P2004", "P2010", "P2020"].includes(error.code) ||
        (error.code === "P2039" && (error.meta as { driverAdapterError?: { cause?: { code?: string } } } | undefined)
          ?.driverAdapterError?.cause?.code === "23514")) {
      return respond({ code: "VALIDATION_FAILED", message: "The record violates a database constraint. Check the dates, ranges and workload values." }, 422);
    }
    if (error.code === "P2034") return respond({ code: "STALE_REVISION", message: "The workspace changed. Reload and try again." }, 409);
  }
  return respond({ code: "UNAVAILABLE", message: process.env.NODE_ENV === "production"
    ? "SmartRoster could not complete the request. Try reloading data in a moment."
    : "The database request failed. Check that PostgreSQL is running and DATABASE_URL in .env points to the migrated database, then reload data." }, 503);
}

async function boundedJson(request: NextRequest): Promise<unknown> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) invalid("Send a JSON request.");
  if (Number(request.headers.get("content-length") ?? 0) > bodyLimit) invalid("Request is too large.");
  const reader = request.body?.getReader();
  if (!reader) return invalid("Request body is required.");
  const decoder = new TextDecoder();
  let size = 0;
  let body = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > bodyLimit) {
      await reader.cancel();
      invalid("Request is too large.");
    }
    body += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(body + decoder.decode());
  } catch {
    return invalid("Request body is not valid JSON.");
  }
}

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(cookieName)?.value;
    const url = request.nextUrl.searchParams;
    if (url.get("resource") === "config") return respond(await getConfiguration(database(), token));
    const selected = month.safeParse(url.get("month"));
    const mode = modeSchema.safeParse(url.get("mode") ?? "draft");
    const version = url.get("version");
    if (!selected.success || !mode.success || (version !== null && !dateWindow.safeParse(Number(version)).success)) {
      return invalid("Select a valid roster month and version.");
    }
    return respond(await getRoster(database(), token, selected.data, mode.data, version === null ? undefined : Number(version)));
  } catch (error) {
    return handle(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!isAllowedWorkspaceRequest(request)) {
      throw new ServiceError("FORBIDDEN", "Workspace actions must originate from this SmartRoster site.");
    }
    const parsed = commands.safeParse(await boundedJson(request));
    if (!parsed.success) return invalid(parsed.error.issues[0].message);
    const command = parsed.data;
    const db = database();
    const token = request.cookies.get(cookieName)?.value;
    switch (command.op) {
      case "bootstrap":
        if (await findWorkspace(db, token)) return respond({ ok: true });
        return withCookie((await createWorkspace(db)).token);
      case "master":
        return respond(await updateConfiguration(db, token, command.revision, command.change));
      case "generate":
        return respond(await generateMonth(db, token, command.binding));
      case "publish":
        return respond(await publishMonth(db, token, command.binding));
      case "preview":
        return respond(await previewChange(db, token, command.binding, command.change, command.selections, command.suggestBackups));
      case "commit":
        return respond(await commitChange(db, token, command.binding, command.change, command.selections));
      case "reset":
        return withCookie((await resetWorkspace(db, token, command.revision)).token);
    }
  } catch (error) {
    return handle(error);
  }
}

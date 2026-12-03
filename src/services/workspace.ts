import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient, Workspace } from "../generated/prisma/client";
import { createDemoInput } from "../demo/seed";
import type { PlanningInput } from "../engine";
import { json, seedConfiguration } from "./config-store";
import type { DbTransaction } from "./config-store";
import { invalid, notFound, ServiceError, stale } from "./errors";

export const workspaceLifetimeSeconds = 14 * 24 * 60 * 60;
const activeSince = (now: Date) => new Date(now.getTime() - workspaceLifetimeSeconds * 1000);

const tokenPattern = /^[a-f0-9]{64}$/;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function findWorkspace(tx: DbTransaction, token: string | undefined, now = new Date()) {
  if (!token || !tokenPattern.test(token)) return null;
  return tx.workspace.findUnique({ where: { tokenHash: hash(token), retiredAt: null, createdAt: { gt: activeSince(now) } } });
}

async function provision(tx: DbTransaction, seed: PlanningInput, now: Date) {
  // Bound creation globally, including resets. This requires no trust in client IP headers.
  // Serialize admission even across the ten-minute bucket rollover.
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(782341, 1)`;
  const bucket = Math.floor(now.getTime() / (10 * 60_000));
  const quota = await tx.demoQuota.upsert({ where: { bucket }, create: { bucket, count: 1 }, update: { count: { increment: 1 } } });
  if (quota.count > 60) throw new ServiceError("RATE_LIMITED", "The demo workspace creation limit has been reached. Try again shortly.");
  if (await tx.workspace.count() >= 500) throw new ServiceError("RATE_LIMITED", "The demo workspace storage limit has been reached.");
  const token = randomBytes(32).toString("hex");
  const { id, revision, asOfDate } = await tx.workspace.create({
    data: { tokenHash: hash(token), asOfDate: seed.asOfDate, incompatibleGroups: json(seed.incompatibleGroups) },
  });
  await seedConfiguration(tx, id, seed);
  return { token, id, revision, asOfDate };
}

export async function cleanupExpiredWorkspaces(db: PrismaClient) {
  const [row] = await db.$queryRaw<{ processed: number }[]>`SELECT smartroster_cleanup_demo() AS processed`;
  return row.processed;
}

export async function createWorkspace(db: PrismaClient, seed = createDemoInput()) {
  await cleanupExpiredWorkspaces(db);
  return db.$transaction(tx => provision(tx, seed, new Date()), { timeout: 20_000 });
}

export async function readWorkspace<T>(db: PrismaClient, token: string | undefined,
  read: (tx: DbTransaction, workspace: Workspace) => Promise<T>) {
  return db.$transaction(async tx => {
    const workspace = await findWorkspace(tx, token);
    if (!workspace) return notFound();
    return read(tx, workspace);
  }, { isolationLevel: "RepeatableRead", timeout: 20_000 });
}

export async function writeWorkspace<T>(db: PrismaClient, token: string | undefined, expectedRevision: number,
  write: (tx: DbTransaction, workspace: Workspace) => Promise<T>, generation = false) {
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision >= 2_147_483_647) invalid("Invalid workspace revision.");
  return db.$transaction(async tx => {
    const workspace = await findWorkspace(tx, token);
    if (!workspace) return notFound();
    if (workspace.revision !== expectedRevision) return stale();
    const updated = await tx.workspace.updateMany({
      where: { id: workspace.id, revision: expectedRevision, retiredAt: null, createdAt: { gt: activeSince(new Date()) } }, data: { revision: { increment: 1 } },
    });
    if (updated.count !== 1) return stale();
    if (generation) {
      const bucket = Math.floor(Date.now() / 60_000);
      const count = workspace.generationBucket === bucket ? workspace.generationCount + 1 : 1;
      if (count > 12) throw new ServiceError("RATE_LIMITED", "The generation limit has been reached. Try again in a minute.");
      await tx.workspace.update({ where: { id: workspace.id }, data: { generationCount: count, generationBucket: bucket } });
    }
    return write(tx, { ...workspace, revision: expectedRevision + 1 });
  }, { isolationLevel: "ReadCommitted", timeout: 25_000, maxWait: 10_000 });
}

export function resetWorkspace(db: PrismaClient, token: string | undefined, expectedRevision: number) {
  return writeWorkspace(db, token, expectedRevision, async (tx, workspace) => {
    await tx.workspace.update({ where: { id: workspace.id }, data: { retiredAt: new Date() } });
    return provision(tx, createDemoInput(), new Date());
  });
}

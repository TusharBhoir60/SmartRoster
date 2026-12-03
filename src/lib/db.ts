import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

export function connectDatabase(url: string) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 5, connectionTimeoutMillis: 5000 }) });
}

const cache = globalThis as typeof globalThis & { smartRosterDatabase?: PrismaClient };

export class MissingDatabaseUrl extends Error {}

export function database(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new MissingDatabaseUrl();
  return cache.smartRosterDatabase ??= connectDatabase(url);
}

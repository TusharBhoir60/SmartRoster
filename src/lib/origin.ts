import type { NextRequest } from "next/server";

const ipv4Loopback = /^127\.(?:25[0-5]|2[0-4]\d|[01]?\d?\d)\.(?:25[0-5]|2[0-4]\d|[01]?\d?\d)\.(?:25[0-5]|2[0-4]\d|[01]?\d?\d)$/;

export function isLoopbackHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "[::1]" || hostname === "::1" || ipv4Loopback.test(hostname);
}

function parseExactOrigin(raw: string | null): URL | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || parsed.origin !== raw) return null;
    return parsed;
  } catch {
    return null;
  }
}

function configuredOrigins(env: NodeJS.ProcessEnv): Set<string> {
  const allowed = new Set<string>();
  const rawList = [env.APP_ORIGIN, ...(env.ALLOWED_ORIGINS?.split(",") ?? [])];
  for (const item of rawList) {
    const parsed = parseExactOrigin(item?.trim() ?? null);
    if (parsed) allowed.add(parsed.origin);
  }
  for (const host of [env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL]) {
    const trimmed = host?.trim();
    if (!trimmed) continue;
    const candidate = trimmed.startsWith("http://") || trimmed.startsWith("https://") ? trimmed : `https://${trimmed}`;
    const parsed = parseExactOrigin(candidate);
    if (parsed) allowed.add(parsed.origin);
  }
  return allowed;
}

export function isAllowedWorkspaceRequest(request: NextRequest, env: NodeJS.ProcessEnv = process.env): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = parseExactOrigin(request.headers.get("origin"));
  if (!origin) return false;

  const expected = request.nextUrl;
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const hostHeader = request.headers.get("host")?.trim();

  // Configured deployment/proxy origins (explicit env or Vercel platform variables only).
  const trusted = configuredOrigins(env);
  if (trusted.has(origin.origin)) {
    // When proxy headers are present, confirm they agree with the trusted origin rather than accepting mismatch.
    if (forwardedHost && forwardedHost !== origin.host) return false;
    if (forwardedProto && `${forwardedProto}:` !== origin.protocol) return false;
    return true;
  }

  // Exact origin match (when not proxied through a mismatched forwarded host).
  if (origin.origin === expected.origin) {
    if (forwardedHost && forwardedHost !== origin.host) return false;
    if (forwardedProto && `${forwardedProto}:` !== origin.protocol) return false;
    return true;
  }

  // Local loopback alias handling (NextURL normalizes 127.0.0.1 and [::1] to "localhost").
  if (isLoopbackHostname(expected.hostname) && isLoopbackHostname(origin.hostname)) {
    if (origin.protocol !== expected.protocol || origin.port !== expected.port) return false;
    if (hostHeader && hostHeader !== origin.host) return false;
    if (forwardedHost && forwardedHost !== origin.host) return false;
    if (forwardedProto && `${forwardedProto}:` !== origin.protocol) return false;
    return true;
  }

  return false;
}

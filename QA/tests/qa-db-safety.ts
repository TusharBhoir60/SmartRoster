export function assertSafeLocalDbUrl(raw: string | undefined, expectedPrefix: "smartroster_test" | "smartroster_browser"): string {
  if (!raw) {
    throw new Error(`Missing isolated local database URL for ${expectedPrefix}*.`);
  }
  const parsed = new URL(raw);
  const localHosts = ["127.0.0.1", "localhost", "[::1]"];
  const pattern = expectedPrefix === "smartroster_test"
    ? /^\/smartroster_test(?:_[a-z0-9]+)?$/
    : /^\/smartroster_browser(?:_[a-z0-9]+)?$/;

  if (!localHosts.includes(parsed.hostname) || !pattern.test(parsed.pathname)) {
    throw new Error(`Refusing unsafe database target: host=${parsed.hostname} path=${parsed.pathname}. Expected local ${expectedPrefix}*.`);
  }
  return raw;
}

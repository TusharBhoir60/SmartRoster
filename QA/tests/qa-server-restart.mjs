import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const line = fs.readFileSync(".env", "utf8").split(/\r?\n/).find(l => l.startsWith("DATABASE_URL="));
if (!line) throw new Error("Missing .env DATABASE_URL");
const baseUrl = line.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "");
const dbUrlObj = new URL(baseUrl);
dbUrlObj.pathname = "/smartroster_browser_qa";
if (!["127.0.0.1", "localhost", "[::1]"].includes(dbUrlObj.hostname) || dbUrlObj.pathname !== "/smartroster_browser_qa") {
  throw new Error(`Refusing unsafe database target: ${dbUrlObj.hostname}${dbUrlObj.pathname}`);
}
const safeDbUrl = dbUrlObj.toString();

const PORT = 3109;
const ORIGIN = `http://localhost:${PORT}`;
const releaseShotDir = "QA/RELEASE/screenshots";
const regShotDir = "QA/evidence/regression";
fs.mkdirSync(releaseShotDir, { recursive: true });
fs.mkdirSync(regShotDir, { recursive: true });

function startServer() {
  return spawn("npx", ["--no-install", "next", "start", "--hostname", "127.0.0.1", "--port", String(PORT)], {
    env: { ...process.env, DATABASE_URL: safeDbUrl },
    stdio: "pipe",
    detached: true,
  });
}

async function waitForServer(url) {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch { }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error("Server failed to start");
}

function stopServer(proc) {
  return new Promise(resolve => {
    if (!proc || proc.exitCode !== null) return resolve();
    proc.once("exit", () => resolve());
    try {
      process.kill(-proc.pid, "SIGTERM");
    } catch {
      return resolve();
    }
    setTimeout(resolve, 2000);
  });
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").slice(0, 16);
}

let server1;
let server2;
const browser = await chromium.launch({ channel: "chrome" });
try {
  server1 = startServer();
  await waitForServer(ORIGIN);
  console.log("SERVER1_STARTED_PID:", server1.pid, "NODE_VERSION:", process.version);

  const ctx1 = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  const page1 = await ctx1.newPage();
  const consoleErrors1 = [];
  const pageErrors1 = [];
  page1.on("console", m => { if (m.type() === "error") consoleErrors1.push(m.text()); });
  page1.on("pageerror", e => pageErrors1.push(e.message));

  // Continuous lifecycle on one workspace before server restart
  await page1.goto(ORIGIN, { waitUntil: "networkidle" });
  await page1.getByRole("button", { name: "Generate roster", exact: true }).click();
  await page1.getByTestId("staffing-fulfilled").waitFor();
  await page1.getByRole("button", { name: "Publish draft", exact: true }).click();
  await page1.getByText("Roster published. Its snapshot is now preserved.").waitFor();
  const prePub1 = await (await page1.request.get(`${ORIGIN}/api/workspace?month=2026-12&mode=published&version=1`)).json();

  // Preview E01 leave Dec 16 -> verify 3 affected duties -> save backups -> Publish 2
  await page1.getByRole("button", { name: "Preview a change", exact: true }).click();
  const panel = page1.getByRole("region", { name: "Change preview" });
  await panel.getByLabel("Employee", { exact: true }).selectOption("E01");
  await panel.getByLabel("Starts", { exact: true }).fill("2026-12-16");
  await panel.getByRole("button", { name: "Preview impact" }).click();
  await panel.getByTestId("preview-missing").waitFor();
  await panel.getByRole("button", { name: "Save change and selected backups" }).click();
  await page1.getByText("Change and selected backups saved to a new draft.").waitFor();
  await page1.getByRole("button", { name: "Publish draft", exact: true }).click();
  await page1.getByText("Roster published. Its snapshot is now preserved.").waitFor();

  // Verify pre-restart refresh on same workspace
  await page1.reload({ waitUntil: "networkidle" });
  const preRefreshFulfilled = await page1.getByTestId("staffing-fulfilled").textContent();
  const preRefreshMissing = await page1.getByTestId("missing-headcount").textContent();
  const preRefreshE01 = await page1.getByTestId("employee-E01-2026-12-16").textContent();
  const cookies = await ctx1.cookies();
  const wsCookie = cookies.find(c => c.name === "smartroster_workspace");
  if (!wsCookie) throw new Error("Missing smartroster_workspace cookie");
  const wsTokenPrefix = wsCookie.value.slice(0, 8);
  const faviconResp = await fetch(`${ORIGIN}/favicon.ico`);
  await ctx1.close();

  console.log("PRE_RESTART_TOKEN_PREFIX:", wsTokenPrefix);
  console.log("PRE_RESTART_FULFILLED:", preRefreshFulfilled, "MISSING:", preRefreshMissing, "E01_DEC16:", preRefreshE01);
  console.log("FAVICON_STATUS:", faviconResp.status);
  console.log("PRE_RESTART_CONSOLE_ERRORS:", JSON.stringify(consoleErrors1));
  console.log("PRE_RESTART_PAGE_ERRORS:", JSON.stringify(pageErrors1));

  // Terminate Server 1 completely, then start Server 2 cleanly
  await stopServer(server1);
  console.log("SERVER1_STOPPED_PID:", server1.pid);
  server1 = null;

  server2 = startServer();
  await waitForServer(ORIGIN);
  console.log("SERVER2_STARTED_PID:", server2.pid);

  // Fresh browser context carrying only the saved session cookie onto the SAME workspace
  const ctx2 = await browser.newContext({ viewport: { width: 1360, height: 900 } });
  await ctx2.addCookies(cookies);
  const page2 = await ctx2.newPage();
  const consoleErrors2 = [];
  const pageErrors2 = [];
  page2.on("console", m => { if (m.type() === "error") consoleErrors2.push(m.text()); });
  page2.on("pageerror", e => pageErrors2.push(e.message));

  await page2.goto(ORIGIN, { waitUntil: "networkidle" });
  await page2.getByTestId("staffing-fulfilled").waitFor();

  // 1) Published 2 (Version 2) with E01 on Leave and 0 missing slots
  await page2.getByRole("button", { name: "Published snapshot", exact: true }).click();
  await page2.getByLabel("Published version").waitFor();
  await page2.getByText("Published 2", { exact: true }).waitFor();
  const pub2VersionText = await page2.getByText("Published 2", { exact: true }).isVisible();
  const pub2Fulfilled = await page2.getByTestId("staffing-fulfilled").textContent();
  const pub2Missing = await page2.getByTestId("missing-headcount").textContent();
  const pub2E01 = await page2.getByTestId("employee-E01-2026-12-16").textContent();
  const shot1 = path.join(releaseShotDir, "restart_01_published2_e01_leave.png");
  const shotReg = path.join(regShotDir, "lifecycle_14_after_server_restart.png");
  await page2.screenshot({ path: shot1, fullPage: true });
  fs.copyFileSync(shot1, shotReg);

  // 2) Published 1 (Version 1) with E01 Working and 0 missing slots (plan byte-equal to pre-restart Published 1)
  await page2.getByLabel("Published version").selectOption("1");
  await page2.getByText("Published 1", { exact: true }).waitFor();
  const pub1Fulfilled = await page2.getByTestId("staffing-fulfilled").textContent();
  const pub1Missing = await page2.getByTestId("missing-headcount").textContent();
  const pub1E01 = await page2.getByTestId("employee-E01-2026-12-16").textContent();
  const postPub1 = await (await page2.request.get(`${ORIGIN}/api/workspace?month=2026-12&mode=published&version=1`)).json();
  if (JSON.stringify(postPub1.plan) !== JSON.stringify(prePub1.plan)) {
    throw new Error("Published 1 plan drifted across server restart");
  }
  const shot2 = path.join(releaseShotDir, "restart_02_published1_e01_working.png");
  await page2.screenshot({ path: shot2, fullPage: true });

  // 3) Live operations reflecting revised roster (E01 on Leave, 0 missing slots, 100% fulfilled)
  await page2.getByRole("button", { name: "Live operations", exact: true }).click();
  await page2.getByTestId("employee-E01-2026-12-16").waitFor();
  const liveFulfilled = await page2.getByTestId("staffing-fulfilled").textContent();
  const liveMissing = await page2.getByTestId("missing-headcount").textContent();
  const liveE01 = await page2.getByTestId("employee-E01-2026-12-16").textContent();
  const liveNoConflicts = await page2.getByText("No mandatory conflicts for this roster.").isVisible();
  const shot3 = path.join(releaseShotDir, "restart_03_live_operations.png");
  await page2.screenshot({ path: shot3, fullPage: true });

  await ctx2.close();

  const h1 = sha256File(shot1);
  const h2 = sha256File(shot2);
  const h3 = sha256File(shot3);
  console.log("POST_RESTART_PUB2:", { visible: pub2VersionText, fulfilled: pub2Fulfilled, missing: pub2Missing, e01Dec16: pub2E01, sha256Prefix: h1 });
  console.log("POST_RESTART_PUB1:", { fulfilled: pub1Fulfilled, missing: pub1Missing, e01Dec16: pub1E01, planImmutable: true, sha256Prefix: h2 });
  console.log("POST_RESTART_LIVE:", { fulfilled: liveFulfilled, missing: liveMissing, e01Dec16: liveE01, noMandatoryConflicts: liveNoConflicts, sha256Prefix: h3 });
  console.log("POST_RESTART_CONSOLE_ERRORS:", JSON.stringify(consoleErrors2));
  console.log("POST_RESTART_PAGE_ERRORS:", JSON.stringify(pageErrors2));

  if (
    faviconResp.status !== 200 ||
    consoleErrors1.length > 0 || pageErrors1.length > 0 ||
    consoleErrors2.length > 0 || pageErrors2.length > 0 ||
    preRefreshFulfilled !== "100%" || preRefreshMissing !== "0" || preRefreshE01 !== "L" ||
    !pub2VersionText || pub2Fulfilled !== "100%" || pub2Missing !== "0" || pub2E01 !== "L" ||
    pub1Fulfilled !== "100%" || pub1Missing !== "0" || pub1E01 !== "W" ||
    liveFulfilled !== "100%" || liveMissing !== "0" || liveE01 !== "L" || !liveNoConflicts ||
    h1 === h2 || h2 === h3 || h1 === h3
  ) {
    throw new Error("Unified server-restart verification failed");
  }
  console.log("SERVER_RESTART_PERSISTENCE_PASS");
} finally {
  await browser.close();
  await stopServer(server1);
  await stopServer(server2);
}

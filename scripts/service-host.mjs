import { spawn } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, ".service");
mkdirSync(dir, { recursive: true });

const lock = path.join(dir, "service.lock");
const stopFile = path.join(dir, "service.stop");
const statusFile = path.join(dir, "service-status.json");
const nodeExe = process.execPath || "C:\\Program Files\\nodejs\\node.exe";
const port = Number(process.env.PORT ?? 4173);
const healthUrl = `http://127.0.0.1:${port}/editor.html`;

let fd;
try {
  fd = openSync(lock, "wx");
} catch {
  let running = false;
  try {
    const prev = JSON.parse(readFileSync(lock, "utf8"));
    process.kill(prev.pid, 0);
    running = true;
  } catch {}
  if (running) process.exit(0);
  try {
    renameSync(lock, `${lock}.retired-${Date.now()}`);
    fd = openSync(lock, "wx");
  } catch {
    process.exit(1);
  }
}

writeFileSync(
  fd,
  JSON.stringify({ pid: process.pid, root, port, startedAt: new Date().toISOString(), childPid: null }),
);
closeSync(fd);
if (existsSync(stopFile)) unlinkSync(stopFile);

let child = null;
let stopping = false;
let failures = 0;
let nextStart = 0;
let lastHealth = null;
let consecutiveBad = 0;
let checking = false;

const writeStatus = (extra = {}) => {
  const value = {
    supervisorPid: process.pid,
    childPid: child?.pid || null,
    port,
    checkedAt: new Date().toISOString(),
    lastHealthyAt: lastHealth,
    restarts: failures,
    state: stopping ? "Stopping" : child ? "Running" : "Waiting",
    ...extra,
  };
  writeFileSync(statusFile, JSON.stringify(value, null, 2));
  writeFileSync(
    lock,
    JSON.stringify({ pid: process.pid, root, port, childPid: child?.pid || null, checkedAt: value.checkedAt }),
  );
};

const launch = () => {
  const out = openSync(path.join(dir, "chronicle.stdout.log"), "a");
  const err = openSync(path.join(dir, "chronicle.stderr.log"), "a");
  child = spawn(nodeExe, [path.join(root, "server.mjs")], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    windowsHide: true,
    stdio: ["ignore", out, err],
  });
  closeSync(out);
  closeSync(err);
  child.once("exit", (code) => {
    child = null;
    consecutiveBad = 0;
    if (!stopping) {
      failures++;
      nextStart = Date.now() + Math.min(10000, 1000 * 2 ** Math.min(failures, 5));
      writeStatus({ state: "Restart scheduled", lastExitCode: code });
    }
  });
  writeStatus({ state: "Starting" });
};

const cleanupAndExit = () => {
  stopping = true;
  if (child && !child.killed) {
    try {
      child.kill();
    } catch {}
  }
  try {
    unlinkSync(lock);
  } catch {}
  process.exit(0);
};

process.on("SIGTERM", cleanupAndExit);
process.on("SIGINT", cleanupAndExit);

launch();

setInterval(async () => {
  if (existsSync(stopFile)) {
    cleanupAndExit();
    return;
  }
  if (!child) {
    if (Date.now() >= nextStart) launch();
    return;
  }
  if (checking) return;
  checking = true;
  try {
    const res = await fetch(healthUrl, { method: "HEAD", signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      lastHealth = new Date().toISOString();
      consecutiveBad = 0;
      failures = 0;
      writeStatus({ state: "Healthy" });
    } else {
      consecutiveBad++;
    }
  } catch {
    consecutiveBad++;
  } finally {
    checking = false;
  }
  if (consecutiveBad >= 4 && child) {
    consecutiveBad = 0;
    try {
      child.kill();
    } catch {}
  }
}, 5000);

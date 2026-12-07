// Container healthcheck. The runtime image is distroless (no shell, no wget),
// so the image's HEALTHCHECK and Compose's healthcheck both run this with node.
//
//   node healthcheck.mjs                    exit 0 if /api/healthz answers 2xx, else 1
//   node healthcheck.mjs --restart-after 3  same, and kill the server on the
//                                           3rd failure in a row
//
// Docker only marks a container unhealthy and never restarts it. With
// --restart-after N (Compose), the Nth failure in a row SIGKILLs the server,
// so the container exits and its restart policy brings it back. Failures only
// count once the server has answered at least once, so a slow first start is
// left to start_period. The count lives in /tmp, which stays writable under
// read_only. Kubernetes ignores all of this: the chart uses httpGet probes.
import { readdir, readFile, readlink, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const STATE_FILE = "/tmp/healthz-failures";
const TIMEOUT_MS = 3000;

/** True when url answers 2xx within timeoutMs. */
export async function probe(url, timeoutMs = TIMEOUT_MS, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * The failure count after one probe. `previous` is null until the server has
 * answered once; failures before that don't count.
 */
export function nextFailures(ok, previous) {
  if (ok) return 0;
  return previous === null ? null : previous + 1;
}

/**
 * PIDs of the server: processes running this same node binary, other than this
 * check and any other check running alongside it. Matching on the binary, not
 * the command line, because Next renames its process ("next-server (v16…)"),
 * and it skips Compose's init (docker-init -- node server.js), PID 1.
 */
export async function serverPids(
  procDir = "/proc",
  self = process.pid,
  execPath = process.execPath,
) {
  const pids = [];
  for (const name of await readdir(procDir)) {
    if (!/^\d+$/.test(name) || Number(name) === self) continue;
    let exe, cmdline;
    try {
      exe = await readlink(`${procDir}/${name}/exe`);
      cmdline = await readFile(`${procDir}/${name}/cmdline`, "utf8");
    } catch {
      continue; // exited since readdir, or not ours to inspect
    }
    if (exe === execPath && !cmdline.includes("healthcheck.mjs")) {
      pids.push(Number(name));
    }
  }
  return pids;
}

async function readFailures(stateFile) {
  try {
    const n = Number.parseInt(await readFile(stateFile, "utf8"), 10);
    return Number.isInteger(n) && n >= 0 ? n : null;
  } catch {
    return null;
  }
}

/** One healthcheck run; resolves to the process exit code. */
export async function run({
  restartAfter,
  url = `http://127.0.0.1:${process.env.PORT || 3000}/api/healthz`,
  stateFile = STATE_FILE,
  fetchImpl = fetch,
  procDir = "/proc",
  kill = (pid) => process.kill(pid, "SIGKILL"),
} = {}) {
  const ok = await probe(url, TIMEOUT_MS, fetchImpl);
  if (!restartAfter) return ok ? 0 : 1;

  const failures = nextFailures(ok, await readFailures(stateFile));
  if (failures !== null) await writeFile(stateFile, `${failures}\n`);
  if (failures !== null && failures >= restartAfter) {
    for (const pid of await serverPids(procDir)) {
      try {
        kill(pid);
      } catch {
        // already gone
      }
    }
  }
  return ok ? 0 : 1;
}

export function parseArgs(argv) {
  const i = argv.indexOf("--restart-after");
  if (i === -1) return {};
  const n = Number(argv[i + 1]);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error("--restart-after needs a whole number of 1 or more");
  }
  return { restartAfter: n };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await run(parseArgs(process.argv.slice(2))));
}

// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  nextFailures,
  parseArgs,
  probe,
  run,
  serverPids,
} from "./healthcheck.mjs";

const answer = (status: number) => async () => new Response(null, { status });
const down = async () => {
  throw new TypeError("fetch failed");
};

let dir: string;
let procDir: string;
let stateFile: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "healthcheck-"));
  procDir = join(dir, "proc");
  stateFile = join(dir, "healthz-failures");
  await mkdir(procDir);
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const NODE = "/nodejs/bin/node";

async function fakeProcess(pid: number, exe: string, argv: string[]) {
  await mkdir(join(procDir, String(pid)));
  await symlink(exe, join(procDir, String(pid), "exe"));
  await writeFile(join(procDir, String(pid), "cmdline"), argv.join("\0") + "\0");
}

describe("probe", () => {
  it("is true only for a 2xx answer", async () => {
    expect(await probe("http://x", 100, answer(200))).toBe(true);
    expect(await probe("http://x", 100, answer(503))).toBe(false);
    expect(await probe("http://x", 100, down)).toBe(false);
  });
});

describe("nextFailures", () => {
  it("resets on success and counts failures after the first answer", () => {
    expect(nextFailures(true, null)).toBe(0);
    expect(nextFailures(true, 2)).toBe(0);
    expect(nextFailures(false, 0)).toBe(1);
    expect(nextFailures(false, 2)).toBe(3);
  });

  it("doesn't count failures before the server has answered once", () => {
    expect(nextFailures(false, null)).toBeNull();
  });
});

describe("serverPids", () => {
  it("finds the node server by its binary, skipping init, itself and other checks", async () => {
    await fakeProcess(1, "/sbin/docker-init", ["/sbin/docker-init", "--", NODE, "server.js"]);
    // Next renames its process, so the command line no longer says server.js.
    await fakeProcess(7, NODE, ["next-server (v16.4.6)"]);
    await fakeProcess(20, NODE, [NODE, "/app/healthcheck.mjs", "--restart-after", "3"]);
    await fakeProcess(30, NODE, [NODE, "/app/healthcheck.mjs"]); // "self"
    await fakeProcess(40, "/usr/bin/other", ["other"]);
    await mkdir(join(procDir, "self"));

    expect(await serverPids(procDir, 30, NODE)).toEqual([7]);
  });
});

describe("run", () => {
  it("without --restart-after, only reports health and keeps no state", async () => {
    expect(await run({ fetchImpl: answer(200), stateFile })).toBe(0);
    expect(await run({ fetchImpl: down, stateFile })).toBe(1);
    await expect(readFile(stateFile, "utf8")).rejects.toThrow();
  });

  it("kills the server on the Nth failure in a row after it has answered", async () => {
    await fakeProcess(7, process.execPath, ["next-server (v16.4.6)"]);
    const kill = vi.fn();
    const opts = { restartAfter: 3, stateFile, procDir, kill };

    // Failing before the first answer counts nothing (start_period's job).
    expect(await run({ ...opts, fetchImpl: down })).toBe(1);
    await expect(readFile(stateFile, "utf8")).rejects.toThrow();

    expect(await run({ ...opts, fetchImpl: answer(200) })).toBe(0);
    expect(await run({ ...opts, fetchImpl: down })).toBe(1);
    expect(await run({ ...opts, fetchImpl: down })).toBe(1);
    expect(kill).not.toHaveBeenCalled();

    expect(await run({ ...opts, fetchImpl: down })).toBe(1);
    expect(kill).toHaveBeenCalledWith(7);
    expect(await readFile(stateFile, "utf8")).toBe("3\n");
  });

  it("starts the count over after a success", async () => {
    const kill = vi.fn();
    const opts = { restartAfter: 2, stateFile, procDir, kill };
    await writeFile(stateFile, "1\n");

    await run({ ...opts, fetchImpl: answer(200) });
    await run({ ...opts, fetchImpl: down });
    expect(kill).not.toHaveBeenCalled();
    expect(await readFile(stateFile, "utf8")).toBe("1\n");
  });
});

describe("parseArgs", () => {
  it("reads --restart-after", () => {
    expect(parseArgs([])).toEqual({});
    expect(parseArgs(["--restart-after", "3"])).toEqual({ restartAfter: 3 });
  });

  it("rejects a missing or invalid count", () => {
    expect(() => parseArgs(["--restart-after"])).toThrow();
    expect(() => parseArgs(["--restart-after", "0"])).toThrow();
    expect(() => parseArgs(["--restart-after", "x"])).toThrow();
  });
});

// @vitest-environment node
import { generateKeyPairSync } from "node:crypto";
import { beforeEach, expect, test, vi } from "vitest";
import { CincError } from "./cinc/errors";

const { req, getConfig, log } = vi.hoisted(() => ({
  req: vi.fn(),
  getConfig: vi.fn(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("./cinc/client", () => ({ cincRequest: req }));
vi.mock("./config", () => ({ getConfig }));
vi.mock("./log", () => ({ log }));

import { checkConfig, checkServer, RETRY_DELAYS_MS } from "./startup";
import { cincPath } from "./cinc/path";

const webuiKey = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
}).privateKey;

const sleep = vi.fn(async () => {});
const fetchError = (code: string) =>
  Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error("why"), { code }) });
const err = (status: number, text: string) => new CincError(status, { error: [text] });

beforeEach(() => {
  vi.resetAllMocks();
  getConfig.mockReturnValue({
    serverUrl: "https://cinc.example.com",
    webuiKey,
    authActor: "pivotal",
  });
});

test("valid configuration passes", () => {
  expect(checkConfig()).toBe(true);
  expect(log.error).not.toHaveBeenCalled();
});

test("invalid configuration is reported with what to set", () => {
  getConfig.mockImplementation(() => {
    throw new Error("Invalid cinc-console configuration — CINC_SERVER_URL: Required");
  });
  expect(checkConfig()).toBe(false);
  expect(log.error).toHaveBeenCalledWith("startup.config_invalid", {
    reason: expect.stringContaining("CINC_SERVER_URL"),
  });
});

test.each([
  ["not a key", "DUMMY"],
  ["the public half", () => generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs1", format: "pem" },
  }).publicKey],
])("a webui key that can't sign is invalid configuration: %s", (_, key) => {
  const value = typeof key === "function" ? key() : key;
  getConfig.mockReturnValue({ webuiKey: value });
  expect(checkConfig()).toBe(false);
  const [, fields] = log.error.mock.calls[0];
  expect(fields.reason).toContain("CINC_WEBUI_KEY");
  expect(JSON.stringify(fields)).not.toContain(value); // never log key material
});

test("a server that accepts the key is reported once, with one request", async () => {
  req.mockResolvedValueOnce({ username: "pivotal" });
  await checkServer(sleep);
  expect(req).toHaveBeenCalledTimes(1);
  expect(req).toHaveBeenCalledWith(
    expect.objectContaining({ user: "pivotal", method: "GET", path: cincPath`/users/${"pivotal"}` }),
  );
  expect(log.info).toHaveBeenCalledWith("startup.server_ok", { server: "https://cinc.example.com" });
});

test("403 means the signature was accepted", async () => {
  req.mockRejectedValueOnce(err(403, "missing read permission"));
  await checkServer(sleep);
  expect(log.info).toHaveBeenCalledWith("startup.server_ok", expect.anything());
});

test.each([
  "Failed to authenticate as 'pivotal'. Ensure that your node_name and client key are correct.",
  "Invalid signature for user or client 'pivotal'",
])("a refused key is an error, and is not retried: %s", async (text) => {
  req.mockRejectedValueOnce(err(401, text));
  await checkServer(sleep);
  expect(req).toHaveBeenCalledTimes(1);
  expect(log.error).toHaveBeenCalledWith(
    "startup.key_refused",
    expect.objectContaining({ actor: "pivotal", fix: expect.stringContaining("CINC_WEBUI_KEY") }),
  );
});

test("without CINC_AUTH_ACTOR a refusal is only a warning: the server may have no pivotal", async () => {
  getConfig.mockReturnValue({ serverUrl: "https://cinc.example.com", webuiKey });
  req.mockRejectedValueOnce(err(401, "Failed to authenticate as 'pivotal'. Ensure"));
  await checkServer(sleep);
  expect(log.warn).toHaveBeenCalledWith("startup.key_refused", expect.anything());
  expect(log.error).not.toHaveBeenCalled();
});

test("a refusal with a path in CINC_SERVER_URL blames the path, not the key", async () => {
  // The signature covers the path the console signs, not the prefix, so an
  // organization URL is refused exactly like a wrong key.
  getConfig.mockReturnValue({
    serverUrl: "https://cinc.example.com/organizations/acme",
    webuiKey,
    authActor: "pivotal",
  });
  req.mockRejectedValueOnce(err(401, "Failed to authenticate as 'pivotal'. Ensure"));
  await checkServer(sleep);
  const [event, fields] = log.error.mock.calls[0];
  expect(event).toBe("startup.key_refused");
  expect(fields.fix).toMatch(/^CINC_SERVER_URL has a path \(\/organizations\/acme\)/);
});

test("a clock the server refuses is named as such", async () => {
  req.mockRejectedValueOnce(
    err(401, "Failed to authenticate as pivotal. Synchronize the clock on your host."),
  );
  await checkServer(sleep);
  expect(log.error).toHaveBeenCalledWith("startup.clock_refused", expect.anything());
});

test("an unreachable server is logged once and retried until it answers", async () => {
  req
    .mockRejectedValueOnce(fetchError("ECONNREFUSED"))
    .mockRejectedValueOnce(fetchError("ECONNREFUSED"))
    .mockRejectedValueOnce(err(503, "starting"))
    .mockResolvedValueOnce({});
  await checkServer(sleep);
  expect(log.warn.mock.calls.map(([event, f]) => [event, f.reason])).toEqual([
    ["startup.server_unreachable", "ECONNREFUSED"],
    ["startup.server_unavailable", "HTTP 503"],
  ]);
  expect(sleep.mock.calls).toEqual(RETRY_DELAYS_MS.slice(0, 3).map((d) => [d]));
  expect(log.info).toHaveBeenCalledWith("startup.server_ok", expect.anything());
});

test.each([
  ["DEPTH_ZERO_SELF_SIGNED_CERT", "CINC_CA_CERT"],
  ["SELF_SIGNED_CERT_IN_CHAIN", "CINC_CA_CERT"],
  ["UNABLE_TO_VERIFY_LEAF_SIGNATURE", "CINC_CA_CERT"],
  ["ERR_TLS_CERT_ALTNAME_INVALID", "CINC_SERVER_URL"],
  ["CERT_HAS_EXPIRED", "certificate"],
])("an untrusted certificate says how to trust it: %s", async (code, fix) => {
  req.mockRejectedValueOnce(fetchError(code)).mockResolvedValueOnce({});
  await checkServer(sleep);
  expect(log.warn).toHaveBeenCalledWith(
    "startup.tls_untrusted",
    expect.objectContaining({ reason: code, fix: expect.stringContaining(fix) }),
  );
});

test("it gives up after the last retry, without throwing", async () => {
  req.mockRejectedValue(fetchError("ECONNREFUSED"));
  await checkServer(sleep);
  expect(req).toHaveBeenCalledTimes(RETRY_DELAYS_MS.length + 1);
  expect(log.warn).toHaveBeenCalledTimes(1);
  expect(log.error).toHaveBeenCalledTimes(1);
  expect(log.error).toHaveBeenCalledWith(
    "startup.gave_up",
    expect.objectContaining({ reason: "ECONNREFUSED" }),
  );
});

test("an answer that isn't a Cinc server's points at the URL", async () => {
  req.mockRejectedValueOnce(new CincError(404, "<html>nginx</html>"));
  await checkServer(sleep);
  expect(log.error).toHaveBeenCalledWith(
    "startup.unexpected_answer",
    expect.objectContaining({ reason: "HTTP 404", fix: expect.stringContaining("CINC_SERVER_URL") }),
  );
});

test("an actor name that can't be signed is reported, not thrown", async () => {
  getConfig.mockReturnValue({ serverUrl: "https://cinc.example.com", webuiKey, authActor: "" });
  await checkServer(sleep);
  expect(req).not.toHaveBeenCalled();
  expect(log.error).toHaveBeenCalledWith(
    "startup.check_failed",
    expect.objectContaining({ fix: expect.stringContaining("CINC_AUTH_ACTOR") }),
  );
});

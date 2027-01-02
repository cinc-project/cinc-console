// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";

const req = vi.fn();
vi.mock("./client", () => ({ cincRequest: (...a: unknown[]) => req(...a) }));

import { CincError } from "./errors";
import { cincPath } from "./path";
import { fetchSigning, forgetRefusals, parseSigning } from "./signing-activity";

const NOW = Date.UTC(2027, 0, 1);

beforeEach(() => {
  req.mockReset();
  forgetRefusals();
});

test("parses clients, including one that never signed", () => {
  const got = parseSigning({
    since: "2026-12-24T00:00:00Z",
    clients: [
      { name: "web01", version: "1.3", last_signed: "2026-12-31T23:00:00Z" },
      { name: "__proto__" },
      { version: "1.0" },
    ],
    users: [],
  });
  expect(got?.since).toBe(Date.UTC(2026, 11, 24));
  expect([...(got?.clients ?? [])]).toEqual([
    ["web01", { version: "1.3", lastSigned: Date.UTC(2026, 11, 31, 23) }],
    ["__proto__", { version: null, lastSigned: null }],
  ]);
});

test.each([null, [], {}, { clients: [] }, { since: "soon", clients: [] }])(
  "%j isn't a signing report",
  (data) => expect(parseSigning(data)).toBeNull(),
);

test("asks the signing route as the user", async () => {
  req.mockResolvedValueOnce({ since: "2026-12-24T00:00:00Z", clients: [] });
  await expect(fetchSigning("anna", "acme", NOW)).resolves.not.toBeNull();
  expect(req).toHaveBeenCalledWith({
    user: "anna",
    org: "acme",
    method: "GET",
    path: cincPath`/_cinc/signing`,
  });
});

test.each([403, 404])("remembers a %i for that user and org for a while", async (status) => {
  req.mockRejectedValue(new CincError(status, {}));
  await expect(fetchSigning("bob", "acme", NOW)).resolves.toBeNull();
  await expect(fetchSigning("bob", "acme", NOW + 60_000)).resolves.toBeNull();
  expect(req).toHaveBeenCalledTimes(1);
  await fetchSigning("anna", "acme", NOW);
  await fetchSigning("bob", "acme", NOW + 11 * 60_000);
  expect(req).toHaveBeenCalledTimes(3);
});

test("a passing failure is null too, but asked again", async () => {
  req.mockRejectedValue(new CincError(502, {}));
  await expect(fetchSigning("anna", "acme", NOW)).resolves.toBeNull();
  await fetchSigning("anna", "acme", NOW);
  expect(req).toHaveBeenCalledTimes(2);
});

// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const { ensureTls } = vi.hoisted(() => ({ ensureTls: vi.fn() }));
vi.mock("./client", () => ({ ensureTls }));
vi.mock("../log", () => ({ log: { warn: vi.fn() } }));

import { MAX_FILE_BYTES, fetchCookbookFile } from "./cookbook-file";

const fetchMock = vi.fn();
const URL_ = "https://store.example.test/file?Signature=abc";
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

test("fetches without our headers, and without following redirects", async () => {
  fetchMock.mockResolvedValue(new Response("package 'nginx'\n"));
  await expect(fetchCookbookFile(URL_)).resolves.toEqual({ text: "package 'nginx'\n" });
  const [, init] = fetchMock.mock.calls[0];
  expect(init.headers).toBeUndefined();
  expect(init.redirect).toBe("error");
  expect(ensureTls).toHaveBeenCalled();
});

test("stops at the size limit, whatever the header says", async () => {
  fetchMock.mockResolvedValueOnce(
    new Response("x", { headers: { "content-length": String(MAX_FILE_BYTES + 1) } }),
  );
  await expect(fetchCookbookFile(URL_)).resolves.toEqual({
    tooLarge: true,
    bytes: MAX_FILE_BYTES + 1,
  });
  fetchMock.mockResolvedValueOnce(new Response(new Uint8Array(MAX_FILE_BYTES + 1)));
  await expect(fetchCookbookFile(URL_)).resolves.toMatchObject({ tooLarge: true });
});

test("recognizes binary files", async () => {
  fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([0x89, 0x50, 0xff])));
  await expect(fetchCookbookFile(URL_)).resolves.toEqual({ binary: true, bytes: 3 });
});

test("reports failures, and refuses other schemes", async () => {
  fetchMock.mockResolvedValueOnce(new Response("no", { status: 403 }));
  await expect(fetchCookbookFile(URL_)).resolves.toHaveProperty("error");
  fetchMock.mockRejectedValueOnce(new TypeError("down"));
  await expect(fetchCookbookFile(URL_)).resolves.toHaveProperty("error");
  fetchMock.mockClear();
  await expect(fetchCookbookFile("file:///etc/passwd")).resolves.toHaveProperty("error");
  expect(fetchMock).not.toHaveBeenCalled();
});

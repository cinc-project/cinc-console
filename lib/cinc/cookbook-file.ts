import "server-only";
import { ensureTls } from "./client";
import { log } from "../log";

export const MAX_FILE_BYTES = 256 * 1024;
const TIMEOUT_MS = 10_000;

export type FileContents =
  | { text: string }
  /** Too big to show; `bytes` is null when the server didn't say how big. */
  | { tooLarge: true; bytes: number | null }
  | { binary: true; bytes: number }
  | { error: string };

/**
 * Fetch one cookbook file from the URL its manifest gives. That URL is signed
 * by the Cinc server itself and short-lived, and points at its file store
 * (often an object store on another host), so the request carries none of our
 * headers: a webui signature must not leave for a host that isn't the Cinc
 * server, and the store refuses one anyway. Redirects aren't followed.
 *
 * Only pass a URL from a manifest just read as the same user. That read is
 * what checked they may see the cookbook.
 */
export async function fetchCookbookFile(url: string): Promise<FileContents> {
  ensureTls();
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return { error: "The server gave no usable address for this file." };
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") {
    return { error: "The server gave no usable address for this file." };
  }
  try {
    const res = await fetch(target, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      // The query string holds the signature, so only the host is logged.
      log.warn("cinc.file_failed", { host: target.host, status: res.status });
      await res.body?.cancel();
      return { error: `The file store answered with an error (${res.status}).` };
    }
    const length = Number(res.headers.get("content-length") ?? NaN);
    if (length > MAX_FILE_BYTES) {
      await res.body?.cancel();
      return { tooLarge: true, bytes: length };
    }
    // The header may be missing or wrong, so count what arrives too.
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = res.body?.getReader();
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_FILE_BYTES) {
        await reader.cancel();
        return { tooLarge: true, bytes: null };
      }
      chunks.push(value);
    }
    const bytes = Buffer.concat(chunks);
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return text.includes("\0") ? { binary: true, bytes: size } : { text };
    } catch {
      return { binary: true, bytes: size };
    }
  } catch (e) {
    log.warn("cinc.file_failed", {
      host: target.host,
      reason: e instanceof Error ? e.name : "unknown",
    });
    return { error: "The file store didn't answer." };
  }
}

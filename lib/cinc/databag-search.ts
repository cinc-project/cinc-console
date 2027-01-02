import "server-only";
import { countEncrypted } from "@/lib/encrypted";
import { cincRequest } from "./client";
import { cincPath } from "./path";
import { safeGet } from "./safe-get";

const MAX_ITEMS = 1000;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * How much of each item in a bag is encrypted, by item id, from one search of
 * the bag's index. Only the counts leave this function: the contents don't
 * belong in the list. An item missing here isn't indexed yet, or is past the
 * first thousand; null means the bag couldn't be searched.
 */
export async function bagEncryption(
  user: string,
  org: string,
  bag: string,
): Promise<Map<string, { encrypted: number; total: number }> | null> {
  const res = await safeGet(() =>
    cincRequest<{ rows?: unknown }>({
      user,
      org,
      method: "GET",
      path: cincPath`/search/${bag}`,
      query: { q: "*:*", rows: MAX_ITEMS, start: 0 },
    }),
  );
  if ("error" in res) return null;
  const rows = Array.isArray(res.data.rows) ? res.data.rows : [];
  return new Map(
    rows.flatMap((row): [string, { encrypted: number; total: number }][] => {
      // Search wraps an item in `raw_data`, beside fields of its own.
      const item = isRecord(row) && isRecord(row.raw_data) ? row.raw_data : row;
      return isRecord(item) && typeof item.id === "string" ? [[item.id, countEncrypted(item)]] : [];
    }),
  );
}

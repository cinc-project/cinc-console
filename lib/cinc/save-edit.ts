import "server-only";
import { mergeEdit } from "@/lib/merge-edit";
import { parseJsonObject, runAction, type ActionResult } from "./action";

/**
 * Save an edited object without undoing what changed on the server since the
 * page loaded: another person's edit, or a node's own run. The object is read
 * again and only the user's changes are put on it; if both sides changed one
 * field, nothing is saved. `loadedJson` is the object the edit started from.
 *
 * The API has no conditional write, so a change that lands between the read and
 * the write is still lost.
 */
export async function saveEdit(
  json: string,
  loadedJson: string,
  io: {
    read: () => Promise<unknown>;
    write: (value: Record<string, unknown>) => Promise<unknown>;
    revalidate: string;
  },
): Promise<ActionResult> {
  const edited = parseJsonObject(json);
  const loaded = parseJsonObject(loadedJson);
  if (!edited.ok || !loaded.ok) return { error: "invalid JSON" };
  let conflict: string | null = null;
  const result = await runAction(
    async () => {
      const current = (await io.read()) as Record<string, unknown>;
      const merged = mergeEdit(loaded.value, edited.value, current);
      if ("conflict" in merged) conflict = merged.conflict;
      else await io.write(merged.value);
    },
    { revalidate: io.revalidate },
  );
  return conflict === null
    ? result
    : {
        error: `Not saved: ${conflict} was changed by someone else after you opened this page. Reload to see their change, then make yours again.`,
      };
}

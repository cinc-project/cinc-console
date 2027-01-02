// Apart from the dialog, which is a client module, so that pages can call it.
import type { GroupPin } from "./promote-dialog";

/** Whether any group could still be moved to the revision. */
export const canPromote = (groups: GroupPin[], revision: string) =>
  groups.some((g) => g.revision !== revision);

import { useEffect, useRef } from "react";

/**
 * Keeps focus with a row as its Move buttons reorder the list, so a keyboard
 * user can press the same button again. At either end that button is disabled,
 * so focus goes to the one that moves the row back. Put `listRef` on the list,
 * whose children are the rows, and `data-move="up" | "down"` on the buttons.
 */
export function useReorderFocus() {
  const listRef = useRef<HTMLOListElement>(null);
  const pending = useRef<{ index: number; delta: -1 | 1 } | null>(null);

  // No dependency list: the reordered rows arrive on whichever render follows.
  useEffect(() => {
    if (!pending.current) return;
    const { index, delta } = pending.current;
    pending.current = null;
    const row = listRef.current?.children[index];
    const [same, opposite] = delta < 0 ? ["up", "down"] : ["down", "up"];
    (
      row?.querySelector<HTMLElement>(`[data-move="${same}"]:not([disabled])`) ??
      row?.querySelector<HTMLElement>(`[data-move="${opposite}"]:not([disabled])`)
    )?.focus();
  });

  /** Call with the row's new index when a move is made. */
  function moved(index: number, delta: -1 | 1) {
    pending.current = { index, delta };
  }

  return { listRef, moved };
}

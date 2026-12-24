import { useEffect, useRef } from "react";

/**
 * Focus for a list whose rows can be removed. The removed row takes its button,
 * and so the user's focus, with it, which would drop them at the top of the
 * page (WCAG 2.4.3). Put `ref` on something that outlives the rows; it gets
 * focus when `count` falls and nothing else has it.
 */
export function useRemovalFocus<T extends HTMLElement>(count: number) {
  const ref = useRef<T>(null);
  const previous = useRef(count);

  useEffect(() => {
    const removed = count < previous.current;
    previous.current = count;
    if (removed && document.activeElement === document.body) ref.current?.focus();
  }, [count]);

  return ref;
}

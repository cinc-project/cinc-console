import { useEffect, useRef } from "react";

const FIELD = "input:not([disabled]), select:not([disabled]), textarea:not([disabled])";

/**
 * Focus for a section that swaps between a view with an Edit button and a form.
 * The swap removes whichever button was pressed, which would drop focus to the
 * top of the page (WCAG 2.4.3): move it to the form's first field on Edit, and
 * back to the Edit button on Save or Cancel.
 */
export function useEditFocus(editing: boolean) {
  const editRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const previous = useRef(editing);

  useEffect(() => {
    if (previous.current === editing) return;
    previous.current = editing;
    if (!editing) {
      editRef.current?.focus();
      return;
    }
    const form = formRef.current;
    (
      form?.querySelector<HTMLElement>(FIELD) ??
      form?.querySelector<HTMLElement>("button:not([disabled])")
    )?.focus();
  }, [editing]);

  return { editRef, formRef };
}

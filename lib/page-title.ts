import type { Metadata } from "next";

/** A route param as the user knows it; a malformed escape is shown as it came. */
function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * `generateMetadata` for an org page: "<label> · <org>", which the root layout
 * completes with the app name. Every page needs its own title (WCAG 2.4.2):
 * it's what tells tabs apart, and what a screen reader announces on navigation.
 * Pass a function when the label comes from the route, e.g. a node's name.
 */
export function orgTitle<P extends { org: string }>(label: string | ((params: P) => string)) {
  return async ({ params }: { params: Promise<P> }): Promise<Metadata> => {
    const decoded = Object.fromEntries(
      Object.entries(await params).map(([k, v]) => [k, decode(v)]),
    ) as P;
    const text = typeof label === "string" ? label : label(decoded);
    return { title: `${text} · ${decoded.org}` };
  };
}

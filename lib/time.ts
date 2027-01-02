// Small, pure time-formatting helpers for the UI. No React and no I/O so they
// unit-test cleanly and can be shared by server and client components alike.

/** "just now" / "5 s ago" / "3 min ago" / "2 h ago" / "4 days ago" from a ms delta. */
export function relativeAgo(deltaMs: number): string {
  const s = Math.max(0, Math.floor(deltaMs / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s} s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

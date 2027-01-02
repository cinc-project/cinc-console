// Small pure helpers for sentences built from counts and names.

/** "1 node", "59 nodes". */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "a", "a and b", "a, b and c". */
export function list(items: string[]): string {
  if (items.length < 2) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Names while they're few, a count once they aren't. */
export function namesOrCount(names: string[], one: string, max = 3): string {
  return names.length > max ? count(names.length, one) : list(names);
}

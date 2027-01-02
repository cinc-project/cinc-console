// Pure: the server's rules for an organization's two names, checked as they're
// typed and again in the server action.

/** Why a short name can't be used, or null. */
export function orgNameError(name: string): string | null {
  if (name === "") return "Enter a short name.";
  if (!/^[a-z0-9]/.test(name)) return "Start with a lowercase letter or a digit.";
  if (!/^[a-z0-9_-]+$/.test(name))
    return "Use only lowercase letters, digits, hyphens and underscores.";
  if (name.length > 255) return "Use at most 255 characters.";
  return null;
}

/** Why a display name can't be used, or null. The server counts bytes. */
export function orgFullNameError(fullName: string): string | null {
  if (fullName.trim() === "") return "Enter a display name.";
  if (/^\s|[\r\n]/.test(fullName)) return "Use one line that doesn't start with a space.";
  if (new TextEncoder().encode(fullName).length > 1023) return "Use a shorter name.";
  return null;
}

/** A short name made from a display name: "Payments & Billing" to "payments-billing". */
export function suggestOrgName(fullName: string): string {
  return fullName
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "-")
    .replace(/^[-_]+|-+$/g, "")
    .slice(0, 255);
}

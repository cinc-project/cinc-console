import { compareVersions } from "@/lib/cinc/fleet";

/** Protocol 1.3 signs with SHA-256; everything before it with SHA-1. */
export function signsWith(version: string | null): "SHA-1" | "SHA-256" | null {
  if (version === null) return null;
  return compareVersions(version, "1.3") < 0 ? "SHA-1" : "SHA-256";
}

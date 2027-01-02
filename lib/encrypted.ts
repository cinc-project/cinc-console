// Pure: recognizing encrypted data bag values by their shape. Nothing here can
// decrypt one, and the console never asks for the secret.

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export type Encryption = {
  /** "AES-256-GCM". */
  cipher: string;
  /** The value format's version, 1 to 3. */
  format: number | null;
};

/** How a value is encrypted, or null if it's plain. */
export function encryptionOf(value: unknown): Encryption | null {
  if (!isRecord(value)) return null;
  if (typeof value.encrypted_data !== "string" || typeof value.cipher !== "string") return null;
  return {
    cipher: value.cipher.toUpperCase(),
    format: typeof value.version === "number" ? value.version : null,
  };
}

/** How many of an item's values are encrypted. Its `id` never is. */
export function countEncrypted(item: unknown): { encrypted: number; total: number } {
  const values = isRecord(item)
    ? Object.entries(item).filter(([key]) => key !== "id").map(([, value]) => value)
    : [];
  return {
    encrypted: values.filter((v) => encryptionOf(v) !== null).length,
    total: values.length,
  };
}

/** The encrypted values that an edit would replace with something else. */
export function changedEncrypted(before: unknown, after: unknown): string[] {
  if (!isRecord(before) || !isRecord(after)) return [];
  return Object.keys(before).filter(
    (key) =>
      encryptionOf(before[key]) !== null &&
      Object.hasOwn(after, key) &&
      JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
}

/** An item's values that anyone who can read the item can read. */
export function plainKeys(item: unknown): string[] {
  return isRecord(item)
    ? Object.keys(item).filter((key) => key !== "id" && encryptionOf(item[key]) === null)
    : [];
}

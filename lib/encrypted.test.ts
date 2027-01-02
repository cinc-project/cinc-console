import { expect, test } from "vitest";
import { changedEncrypted, countEncrypted, encryptionOf } from "./encrypted";

const secret = (data = "YQ==") => ({ encrypted_data: data, iv: "eA==", version: 3, cipher: "aes-256-gcm" });

test("recognizes an encrypted value by its shape", () => {
  expect(encryptionOf(secret())).toEqual({ cipher: "AES-256-GCM", format: 3 });
  expect(encryptionOf({ encrypted_data: "YQ==" })).toBeNull();
  expect(encryptionOf("encrypted_data")).toBeNull();
  expect(encryptionOf(null)).toBeNull();
});

test("counts values without the id", () => {
  expect(countEncrypted({ id: "db", host: "a", password: secret() })).toEqual({ encrypted: 1, total: 2 });
  expect(countEncrypted({ id: "db" })).toEqual({ encrypted: 0, total: 0 });
});

test("names encrypted values that were replaced, not removed or untouched ones", () => {
  const before = { id: "db", a: secret(), b: secret(), c: secret(), host: "x" };
  const after = { id: "db", a: secret(), b: "plain", host: "y" };
  expect(changedEncrypted(before, after)).toEqual(["b"]);
});

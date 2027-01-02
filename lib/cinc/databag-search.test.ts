// @vitest-environment node
import { expect, test, vi } from "vitest";
import { CincError } from "./errors";

const { cincRequest } = vi.hoisted(() => ({ cincRequest: vi.fn() }));
vi.mock("./client", () => ({ cincRequest }));
import { bagEncryption } from "./databag-search";

test("counts each item's encrypted values from one search", async () => {
  const secret = { encrypted_data: "YQ==", cipher: "aes-256-cbc" };
  cincRequest.mockResolvedValueOnce({
    rows: [
      { name: "data_bag_item_s_db", raw_data: { id: "db", host: "a", password: secret } },
      { id: "flat", k: secret },
      { nothing: true },
    ],
  });
  expect([...(await bagEncryption("anna", "acme", "secrets"))!]).toEqual([
    ["db", { encrypted: 1, total: 2 }],
    ["flat", { encrypted: 1, total: 1 }],
  ]);
});

test("is null when the bag can't be searched", async () => {
  cincRequest.mockRejectedValueOnce(new CincError(403, "no"));
  expect(await bagEncryption("bob", "acme", "secrets")).toBeNull();
});

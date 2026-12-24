import { expect, test, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { AclEditor, type AclView } from "./acl-editor";

const entry = { actors: ["anna"], groups: ["admins"] };
const acl: AclView = { create: entry, read: entry, update: entry, delete: entry, grant: entry };

test("keeps focus in the row through edit, remove, cancel and save", async () => {
  render(<AclEditor acl={acl} onSave={async () => ({ ok: true })} />);
  const edit = () => screen.getByRole("button", { name: "Edit read" });
  const field = () => screen.getByLabelText("Add to users and clients (read)");

  await userEvent.click(edit());
  expect(field()).toHaveFocus();
  await userEvent.click(screen.getByRole("button", { name: "Remove anna from read" }));
  expect(field()).toHaveFocus();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(edit()).toHaveFocus();

  await userEvent.click(edit());
  await userEvent.click(screen.getByRole("button", { name: "Save read" }));
  await waitFor(() => expect(edit()).toHaveFocus());
});

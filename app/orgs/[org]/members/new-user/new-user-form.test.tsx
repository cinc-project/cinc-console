import { expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../users/actions", () => ({}));

import { NewUserForm } from "./new-user-form";

test("marks a bad username invalid and describes why", async () => {
  render(<NewUserForm org="acme" authMode="local" onCreate={vi.fn()} />);
  const username = screen.getByLabelText("Username");
  await userEvent.type(username, "Bad Name");
  expect(username).toBeInvalid();
  expect(username).toHaveAccessibleDescription(/Use only lowercase letters/);
});

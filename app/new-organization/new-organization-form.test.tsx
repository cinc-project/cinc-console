import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";
import { NewOrganizationForm } from "./new-organization-form";

const created = { name: "payments", validator: "payments-validator", privateKey: "PEM", member: true };

it("suggests a short name, creates the organization and shows its key", async () => {
  const onCreate = vi.fn(async () => created);
  const { container } = render(<NewOrganizationForm onCreate={onCreate} />);
  await userEvent.type(screen.getByLabelText("Display name"), "Payments");
  expect(screen.getByLabelText("Short name")).toHaveValue("payments");
  expect(await axe(container)).toHaveNoViolations();
  await userEvent.click(screen.getByRole("button", { name: "Create organization" }));
  expect(onCreate).toHaveBeenCalledWith("payments", "Payments");
  expect(await screen.findByRole("heading", { name: "payments is ready" })).toHaveFocus();
  expect(screen.getByLabelText("Private key for payments-validator")).toHaveValue("PEM");
  expect(screen.getByRole("link", { name: "Open payments" })).toHaveAttribute("href", "/orgs/payments");
  expect(await axe(container)).toHaveNoViolations();
});

it("keeps a short name that was typed, and explains a taken one", async () => {
  render(<NewOrganizationForm onCreate={async () => ({ error: "conflict" })} />);
  await userEvent.type(screen.getByLabelText("Short name"), "pay");
  await userEvent.type(screen.getByLabelText("Display name"), "Payments");
  expect(screen.getByLabelText("Short name")).toHaveValue("pay");
  await userEvent.click(screen.getByRole("button", { name: "Create organization" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("already exists");
});

it("says so when the server didn't add the creator", async () => {
  render(<NewOrganizationForm onCreate={async () => ({ ...created, member: false })} />);
  await userEvent.type(screen.getByLabelText("Display name"), "Payments");
  await userEvent.click(screen.getByRole("button", { name: "Create organization" }));
  expect(await screen.findByText(/didn't add you to payments/)).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Open payments" })).not.toBeInTheDocument();
});

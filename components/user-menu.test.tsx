import { beforeEach, expect, test, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "@/test/axe";

const { push, refresh } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));
import { UserMenu } from "./user-menu";

beforeEach(() => push.mockReset());
const trigger = () => screen.getByRole("button", { name: "AA, account menu for Anna Admin" });

test("opens, closes on Escape and gives focus back", async () => {
  const { container } = render(<UserMenu name="Anna Admin" />);
  expect(trigger()).toHaveAttribute("aria-expanded", "false");
  await userEvent.click(trigger());
  expect(screen.getByRole("link", { name: "Your profile" })).toHaveAttribute("href", "/profile");
  expect(await axe(container)).toHaveNoViolations();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("link", { name: "Your profile" })).not.toBeInTheDocument();
  expect(trigger()).toHaveFocus();
});

test("closes when Tab leaves it", async () => {
  render(
    <>
      <UserMenu name="Anna Admin" />
      <button type="button">After</button>
    </>,
  );
  await userEvent.click(trigger());
  await userEvent.tab();
  await userEvent.tab();
  await userEvent.tab();
  expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  expect(trigger()).toHaveAttribute("aria-expanded", "false");
});

test("signs out from the keyboard", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response());
  vi.stubGlobal("fetch", fetch);
  render(<UserMenu name="Anna Admin" />);
  trigger().focus();
  await userEvent.keyboard("{Enter}");
  await userEvent.tab();
  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  expect(fetch).toHaveBeenCalledWith("/api/auth/logout", { method: "POST" });
  await waitFor(() => expect(push).toHaveBeenCalledWith("/login"));
  vi.unstubAllGlobals();
});

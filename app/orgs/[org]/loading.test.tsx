import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import Loading from "./loading";

test("tells screen readers the page is loading", () => {
  render(<Loading />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading…");
});

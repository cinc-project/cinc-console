import { useState } from "react";
import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { JsonEditor } from "./json-editor";

function Harness() {
  const [value, setValue] = useState("{}");
  return <JsonEditor value={value} onChange={setValue} />;
}

test("ties the parse error to the editor", async () => {
  render(<Harness />);
  const editor = screen.getByRole("textbox", { name: "JSON editor" });
  await userEvent.type(editor, "x");
  expect(editor).toBeInvalid();
  expect(editor).toHaveAccessibleDescription(/^Invalid JSON: /);
});

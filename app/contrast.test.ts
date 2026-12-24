// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");

function token(name: string): string {
  const m = css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`));
  if (!m) throw new Error(`no --${name} hex token in globals.css`);
  return m[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(token(a)), luminance(token(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// axe doesn't check non-text contrast, so the tokens that draw field edges and
// focus rings are checked here (WCAG 1.4.11).
test.each(["control", "link"])("--%s has 3:1 contrast on every surface", (name) => {
  for (const surface of ["bg", "surface", "surface-2"]) {
    expect(contrast(name, surface), surface).toBeGreaterThanOrEqual(3);
  }
});

test.each(["text", "muted", "link"])("--%s has 4.5:1 text contrast on every surface", (name) => {
  for (const surface of ["bg", "surface", "surface-2"]) {
    expect(contrast(name, surface), surface).toBeGreaterThanOrEqual(4.5);
  }
});

// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  addRelease,
  extractSection,
  renderBullets,
  splitSections,
} from "./changelog.mjs";

const PREAMBLE = `# Changelog

All notable changes to this project are documented in this file.

`;

const CHANGELOG = `${PREAMBLE}## 0.4.0 - 2026-06-30

### Merged pull requests

- Use matched brackets in the missing-count range query (#58)

## 0.1.0

- Initial release of Cinc Console.
`;

describe("splitSections", () => {
  it("keeps the preamble out of the sections", () => {
    const { preamble, sections } = splitSections(CHANGELOG);
    expect(preamble).toBe(PREAMBLE);
    expect(sections.map((s) => s.heading)).toEqual(["## 0.4.0 - 2026-06-30", "## 0.1.0"]);
  });

  it("round-trips a changelog byte-for-byte", () => {
    const { preamble, sections } = splitSections(CHANGELOG);
    expect(preamble + sections.map((s) => `${s.heading}\n${s.body}`).join("")).toBe(CHANGELOG);
  });

  it("treats a file with no sections as all preamble", () => {
    expect(splitSections("# Changelog\n")).toEqual({ preamble: "# Changelog\n", sections: [] });
  });
});

describe("renderBullets", () => {
  it("splits dependency bumps out of the main list", () => {
    expect(
      renderBullets([
        "Add Duplicate for roles and environments (#59)",
        "chore(deps): bump next from 16.2.9 to 16.2.11 (#72)",
        "Triage Semgrep findings as false positives (#64)",
        "chore(deps-dev): bump the development-dependencies group (#71)",
      ]),
    ).toBe(
      `### Merged pull requests

- Add Duplicate for roles and environments (#59)
- Triage Semgrep findings as false positives (#64)

### Dependency updates

- chore(deps): bump next from 16.2.9 to 16.2.11 (#72)
- chore(deps-dev): bump the development-dependencies group (#71)
`,
    );
  });

  it("omits a heading for an empty group", () => {
    expect(renderBullets(["Only a change (#1)"])).not.toContain("Dependency updates");
    expect(renderBullets(["chore(deps): bump x (#1)"])).not.toContain("### Merged pull requests");
  });

  it("does not collide with the Added/Changed headings a curated section uses", () => {
    const out = renderBullets(["Only a change (#1)"]);
    expect(out).not.toMatch(/^### Changed?$/m);
    expect(out).not.toMatch(/^### Added$/m);
  });

  // GitHub renders a bare tag in release notes as HTML: v0.17.0's "<select>"
  // swallowed every entry after it.
  it("escapes HTML tags so a PR title renders as text", () => {
    const out = renderBullets([
      "Don't navigate from the organization <select> on change (#1)",
      "Drop </form> and <!-- comments --> (#2)",
    ]);
    expect(out).toContain("- Don't navigate from the organization \\<select> on change (#1)");
    expect(out).toContain("- Drop \\</form> and \\<!-- comments --> (#2)");
  });

  it("leaves code spans, existing escapes and plain less-than signs alone", () => {
    for (const title of [
      "Replace `<select>` with a menu (#1)",
      "Replace \\<select> with a menu (#2)",
      "Warn when free space < 10% (#3)",
    ]) {
      expect(renderBullets([title])).toContain(`- ${title}\n`);
    }
  });
});

describe("addRelease", () => {
  it("inserts the new section below the preamble and above the previous release", () => {
    const after = addRelease(CHANGELOG, "0.5.0", "2026-07-29", ["Add a thing (#80)"]);
    expect(after.startsWith(`${PREAMBLE}## 0.5.0 - 2026-07-29\n`)).toBe(true);
    expect(after.indexOf("## 0.5.0")).toBeLessThan(after.indexOf("## 0.4.0"));
    expect(after).toContain("## 0.1.0\n\n- Initial release of Cinc Console.\n");
  });

  it("absorbs an Unreleased section, keeping its hand-written prose", () => {
    const withUnreleased = `${PREAMBLE}## Unreleased

### Added

- Added \`.env.example\` with documented defaults.

## 0.4.0 - 2026-06-30

- old
`;
    const after = addRelease(withUnreleased, "0.5.0", "2026-07-29", ["Add a thing (#80)"]);
    expect(after).not.toContain("## Unreleased");
    expect(after).toContain("## 0.5.0 - 2026-07-29\n\n### Added\n");
    expect(after).toContain("- Added `.env.example` with documented defaults.");
    expect(after).toContain("### Merged pull requests\n\n- Add a thing (#80)");
    // The absorbed section must not swallow the release below it.
    expect(after).toContain("## 0.4.0 - 2026-06-30");
  });

  it("leaves exactly one blank line before the next heading", () => {
    const after = addRelease(CHANGELOG, "0.5.0", "2026-07-29", ["Add a thing (#80)"]);
    expect(after).toContain("- Add a thing (#80)\n\n## 0.4.0");
  });

  it("leaves exactly one blank line after its own heading", () => {
    for (const base of [CHANGELOG, `${PREAMBLE}## Unreleased\n\n- curated\n`]) {
      const after = addRelease(base, "0.5.0", "2026-07-29", ["Add a thing (#80)"]);
      expect(after).toMatch(/^## 0\.5\.0 - 2026-07-29\n\n\S/m);
    }
  });

  it("never emits three consecutive newlines anywhere", () => {
    const after = addRelease(CHANGELOG, "0.5.0", "2026-07-29", ["Add a thing (#80)"]);
    expect(after).not.toContain("\n\n\n");
  });

  it("drops leading blank lines of absorbed prose but keeps its first line's indent", () => {
    const base = `${PREAMBLE}## Unreleased\n\n \t\n\n  indented note\n\n\n`;
    const after = addRelease(base, "0.5.0", "2026-07-29", ["Add a thing (#80)"]);
    expect(after).toContain(
      "## 0.5.0 - 2026-07-29\n\n  indented note\n\n### Merged pull requests\n",
    );
  });

  it("treats a whitespace-only Unreleased section as having no prose", () => {
    const base = `${PREAMBLE}## Unreleased\n\n  \n\t\n`;
    const after = addRelease(base, "0.5.0", "2026-07-29", ["Add a thing (#80)"]);
    expect(after).toBe(
      `${PREAMBLE}## 0.5.0 - 2026-07-29\n\n### Merged pull requests\n\n- Add a thing (#80)\n\n`,
    );
  });

  // Code-scanning #31/#32: `/\s+$/` backtracks quadratically on a long
  // whitespace run that isn't at the end (200k spaces took ~30s). Trimming
  // must stay linear however the Unreleased prose is shaped.
  it("trims a long interior whitespace run in linear time", () => {
    const base = `${PREAMBLE}## Unreleased\n\n- a${" ".repeat(200_000)}b\n`;
    const start = performance.now();
    const after = addRelease(base, "0.5.0", "2026-07-29", ["Add a thing (#80)"]);
    expect(performance.now() - start).toBeLessThan(1_000);
    expect(after).toContain(`- a${" ".repeat(200_000)}b\n\n### Merged pull requests`);
  });
});

describe("extractSection", () => {
  it("returns just the body, for use as release notes", () => {
    expect(extractSection(CHANGELOG, "0.4.0")).toBe(
      "### Merged pull requests\n\n- Use matched brackets in the missing-count range query (#58)\n",
    );
  });

  it("matches on the version token, not a prefix", () => {
    expect(extractSection(CHANGELOG, "0.4")).toBe("");
    expect(extractSection(CHANGELOG, "0.9.9")).toBe("");
  });
});

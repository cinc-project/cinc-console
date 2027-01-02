// @vitest-environment node
import { expect, test } from "vitest";
import { defaultFile, parseManifest } from "./cookbook-manifest";

const metadata = {
  description: "Installs nginx",
  dependencies: { openssl: ">= 8.0", apt: ">= 0.0.0" },
  platforms: { ubuntu: ">= 20.04" },
};
const entry = (path: string, name = path.split("/").pop()) => ({ name, path, url: `https://s/${path}` });

const segments = {
  metadata,
  recipes: [entry("recipes/ssl.rb"), entry("recipes/default.rb")],
  templates: [entry("templates/default/site.conf.erb")],
  root_files: [entry("README.md"), entry("metadata.rb")],
};

test("reads the segmented manifest", () => {
  const m = parseManifest("nginx", segments);
  expect(m.recipes).toEqual(["nginx", "nginx::ssl"]);
  expect(m.dependencies).toEqual([
    { name: "openssl", constraint: ">= 8.0" },
    { name: "apt", constraint: "Any version" },
  ]);
  expect(m.files.map((f) => [f.folder, f.label])).toEqual([
    ["recipes", "default.rb"],
    ["recipes", "ssl.rb"],
    ["templates", "site.conf.erb"],
    ["", "metadata.rb"],
    ["", "README.md"],
  ]);
});

test("reads the all_files manifest the same way", () => {
  const all_files = [...segments.recipes, ...segments.templates, ...segments.root_files].map((f) => ({
    ...f,
    name: f.path,
  }));
  expect(parseManifest("nginx", { metadata, all_files })).toEqual(parseManifest("nginx", segments));
});

test("opens the default recipe first, else the README", () => {
  expect(defaultFile(parseManifest("nginx", segments).files)?.path).toBe("recipes/default.rb");
  const docs = { root_files: segments.root_files };
  expect(defaultFile(parseManifest("nginx", docs).files)?.path).toBe("README.md");
});

test("survives a body it doesn't understand", () => {
  expect(parseManifest("x", null).files).toEqual([]);
  expect(parseManifest("x", { recipes: [null, {}, 3] }).files).toEqual([]);
});

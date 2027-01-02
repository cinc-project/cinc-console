// Pure: read a cookbook version's manifest (`GET /cookbooks/NAME/VERSION`).

export type ManifestFile = {
  /** Unique in the manifest: "recipes/ssl.rb". */
  path: string;
  /** "recipes", "templates", …, or "" for files at the top. */
  folder: string;
  /** Its name under that folder; `default/` is the norm for templates, so it's left out. */
  label: string;
  /** Where the server keeps its contents. Never sent to the browser. */
  url: string | null;
};

export type CookbookManifest = {
  description: string | null;
  /** Run list names: "nginx", "nginx::ssl". */
  recipes: string[];
  dependencies: { name: string; constraint: string }[];
  platforms: { name: string; constraint: string }[];
  files: ManifestFile[];
};

/** Manifest sections before API version 2, in the order to list them. */
const FOLDERS = [
  "recipes",
  "attributes",
  "templates",
  "files",
  "libraries",
  "resources",
  "providers",
  "definitions",
];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

/** `{ openssl: ">= 8.0" }` as rows. Chef writes "no constraint" as ">= 0.0.0". */
function constraints(v: unknown): { name: string; constraint: string }[] {
  if (!isRecord(v)) return [];
  return Object.entries(v).map(([name, c]) => ({
    name,
    constraint: typeof c === "string" && c !== ">= 0.0.0" ? c : "Any version",
  }));
}

function fileOf(entry: unknown): ManifestFile | null {
  if (!isRecord(entry)) return null;
  // `path` is there in every API version; v2's `name` repeats it.
  const path = str(entry.path) ?? str(entry.name);
  if (!path) return null;
  const slash = path.indexOf("/");
  const top = slash < 0 ? "" : path.slice(0, slash);
  const folder = FOLDERS.includes(top) ? top : "";
  const rest = folder ? path.slice(slash + 1) : path;
  return {
    path,
    folder,
    label: folder === "templates" || folder === "files" ? rest.replace(/^default\//, "") : rest,
    url: str(entry.url),
  };
}

export function parseManifest(name: string, data: unknown): CookbookManifest {
  const body = isRecord(data) ? data : {};
  const metadata = isRecord(body.metadata) ? body.metadata : {};
  const entries = [...FOLDERS, "root_files", "all_files"].flatMap((k) => {
    const v = body[k];
    return Array.isArray(v) ? v : [];
  });
  const byPath = new Map<string, ManifestFile>();
  for (const e of entries) {
    const f = fileOf(e);
    if (f && !byPath.has(f.path)) byPath.set(f.path, f);
  }
  const rank = (f: ManifestFile) => (f.folder ? FOLDERS.indexOf(f.folder) : FOLDERS.length);
  const files = [...byPath.values()].sort(
    (a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label),
  );

  const recipes = new Set<string>();
  for (const f of files) {
    const m = f.folder === "recipes" ? /^([^/]+)\.(rb|ya?ml|json)$/.exec(f.label) : null;
    if (m) recipes.add(m[1] === "default" ? name : `${name}::${m[1]}`);
  }
  return {
    description: str(metadata.description),
    recipes: [...recipes].sort(
      // The default recipe is the bare name, and goes first.
      (a, b) => Number(a !== name) - Number(b !== name) || a.localeCompare(b),
    ),
    dependencies: constraints(metadata.dependencies),
    platforms: constraints(metadata.platforms),
    files,
  };
}

/** The file to open first: a recipe, the README, or whatever there is. */
export function defaultFile(files: ManifestFile[]): ManifestFile | undefined {
  return (
    files.find((f) => f.path === "recipes/default.rb") ??
    files.find((f) => f.folder === "recipes") ??
    files.find((f) => /^readme/i.test(f.path)) ??
    files[0]
  );
}

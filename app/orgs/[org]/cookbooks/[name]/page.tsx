import { orgTitle } from "@/lib/page-title";
import { permissionsHref } from "@/lib/acl-kinds";
import { currentUser } from "@/lib/guard";
import { compareVersions } from "@/lib/cinc/fleet";
import { fetchCookbookFile } from "@/lib/cinc/cookbook-file";
import { defaultFile, parseManifest } from "@/lib/cinc/cookbook-manifest";
import { getCookbookVersion, listCookbookVersions } from "@/lib/cinc/cookbooks";
import { safeGet, explainRead } from "@/lib/cinc/safe-get";
import { permissionsDenied } from "@/lib/cinc/acl-access";
import { CookbookActions } from "@/components/cookbook/cookbook-actions";
import { CookbookContents } from "@/components/cookbook/cookbook-contents";
import { CookbookUsedBy } from "@/components/used-by/cookbook-used-by";
import { cookbookInUse, cookbookVersionInUse } from "@/components/used-by/in-use";
import { cookbookUsage, versionStanding } from "@/lib/cinc/used-by";
import { VersionSelect } from "@/components/cookbook/version-select";
import { PermissionsButton } from "@/components/permissions-button";
import { PageHeader } from "@/components/ui/page-header";
import { deleteCookbookAction, deleteCookbookVersionAction } from "../actions";

export const generateMetadata = orgTitle<{ org: string; name: string }>((p) => `${p.name} · Cookbooks`);

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default async function CookbookDetail({
  params,
  searchParams,
}: {
  params: Promise<{ org: string; name: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { org, name: raw } = await params;
  const query = await searchParams;
  const name = decodeURIComponent(raw);
  const user = await currentUser();
  const [res, denied] = await Promise.all([
    safeGet(() => listCookbookVersions(user, org, name)),
    permissionsDenied(user, org, { kind: "cookbooks", name }),
  ]);
  if ("error" in res) {
    return <p className="text-sm text-danger">{explainRead(res.error)}</p>;
  }
  const versions = [...res.data].sort((a, b) => compareVersions(b, a));
  if (versions.length === 0) {
    return <p className="text-sm text-danger">{explainRead("not found")}</p>;
  }
  const path = `/orgs/${encodeURIComponent(org)}/cookbooks/${encodeURIComponent(name)}`;
  const asked = one(query.version);
  // A version that's gone (or never was) falls back to the newest.
  const version = asked && versions.includes(asked) ? asked : versions[0];
  const [body, usage] = await Promise.all([
    safeGet(() => getCookbookVersion(user, org, name, version)),
    cookbookUsage(user, org, name, version),
  ]);
  const standing = versionStanding(version, versions, usage);
  const manifest = "error" in body ? null : parseManifest(name, body.data);
  const wanted = one(query.file);
  // The browser names a file by its path; only the manifest's own URL for it is
  // ever fetched.
  const file = manifest
    ? (manifest.files.find((f) => f.path === wanted) ?? defaultFile(manifest.files))
    : undefined;
  const contents = file
    ? file.url
      ? await fetchCookbookFile(file.url)
      : { error: "The server gave no address for this file." }
    : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title={name}
        kind="cookbooks"
        titleClassName="break-all font-mono"
        description={manifest?.description}
        actions={
          <span className="flex flex-wrap items-center gap-2">
            <PermissionsButton
              href={permissionsHref(org, { kind: "cookbooks", name })}
              denied={denied}
            />
            <CookbookActions
              org={org}
              name={name}
              version={version}
              versions={versions.length}
              versionInUse={cookbookVersionInUse(org, name, version, usage, standing)}
              cookbookInUse={cookbookInUse(org, name, usage, standing)}
              onDeleteVersion={deleteCookbookVersionAction.bind(null, org, name)}
              onDeleteCookbook={deleteCookbookAction.bind(null, org, name)}
            />
          </span>
        }
      />
      <VersionSelect versions={versions} current={version} />
      {"error" in body || !manifest ? (
        <p role="alert" className="text-sm text-danger">
          {explainRead("error" in body ? body.error : "not found")}
        </p>
      ) : (
        <CookbookContents
          manifest={manifest}
          file={file}
          contents={contents}
          usedBy={
            <CookbookUsedBy
              org={org}
              name={name}
              version={version}
              usage={usage}
              standing={standing}
            />
          }
          fileHref={(p) => `${path}?${new URLSearchParams({ version, file: p })}`}
        />
      )}
    </div>
  );
}

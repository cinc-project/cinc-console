# CLAUDE.md

Guidance for Claude Code when working in cinc-console.

cinc-console is a Next.js web console for a **Cinc** Infra Server. Users log in
with a server username/password; the app signs every server request with the
**webui key** while impersonating the user (`X-Ops-Request-Source: web`), so the
**server enforces each user's ACLs** — the console never decides permissions.

> In user-facing copy say **Cinc**, never "Chef Server". Keep Chef API schema
> tokens (`chef_environment`, `Chef::Role`, `json_class`) as-is — those are the
> wire format.

## Commands

- `make help` — list targets. `pnpm` is the package manager.
- `make dev` / `pnpm dev` — dev server at http://localhost:3000.
- `make test` / `pnpm test` — Vitest (run once). `pnpm test <name>` filters.
- `make build` / `pnpm build` — production build (also the type check).
- `make lint` — eslint. `make check` — test + lint + build (CI parity).
- `make e2e` — Playwright (`e2e/`) against a throwaway cinc-server-ng (pinned in `scripts/e2e.sh`, seeded from `e2e/fixtures/state`).
- `make smoke` — build the image and verify `/api/healthz` (needs Docker).
- `make packages` / `make test-package PKG=… IMAGE=…` — the `.deb`/`.rpm` in `packaging/`, an add-on to cinc-server-ng's package (needs Docker and Go). See `docs/PACKAGES.md`.
- `make helm-lint` / `make helm-template` — validate the chart.
- `make release-pr VERSION=0.5.0` — open the release PR. See `RELEASING.md`.

Run `make check` before committing.

## Releasing

Never hand-edit a version. `scripts/set-version.mjs` is the only thing that knows
where the version lives (`package.json`, `Chart.yaml` `version` + `appVersion`);
adding a fourth place means adding a target there plus a test. `values.yaml` keeps
`image.tag: ""` on purpose so it defers to `.Chart.AppVersion`.

`make release-pr VERSION=x.y.z` opens a PR with the bump and a generated
CHANGELOG section; merging it tags, publishes the Release, and builds the image
from the tagged commit. Two `set-version.mjs --check` guards refuse to tag or
build a tree whose versions disagree with the tag. Full flow in `RELEASING.md`.

## This is Next.js 16 — not the one in your training data

Read `node_modules/next/dist/docs/` before using an unfamiliar API. Key changes
this project relies on:

- **`proxy.ts`, not `middleware.ts`.** The root `proxy.ts` exports `proxy()` and
  gates unauthenticated users to `/login`.
- **Async request APIs.** `cookies()`, `headers()`, and route/page `params` are
  Promises — always `await` them (`const { org } = await params`).
- Turbopack is the default bundler; `output: "standalone"` for the container.

## Architecture

Single app, three layers; the webui key and signing are **server-only**.

```
app/                 UI (RSC + client components) + route handlers + server actions
  api/healthz        liveness/readiness (Dockerfile + Helm probes depend on it)
  api/auth/*         login (authenticate_user) / logout
  login/             username+password form
  orgs/[org]/<kind>/ list / [name] detail / new — one dir per object type
lib/cinc/            server-only Cinc client (NEVER import into a client component)
  signing.ts         v1.3 SHA-256 signing — faithful port of cinc-api; conformance-tested
  client.ts          signed transport; webui impersonation headers; TLS/CA; CincError
  resource.ts        makeResource(kind) -> list/get/create/update/remove
  action.ts          runAction() maps CincError -> { ok } | { error } (403 -> "forbidden")
  safe-get.ts        safeGet() for reads; explainRead() for messages
  list-details.ts    the lists' extra columns; null = unreadable
  save-edit.ts       saveEdit(): re-reads the object and merges the edit onto it
                     (lib/merge-edit.ts); every save of a whole object uses it
  bulk-nodes.ts      one operation on a batch of nodes, a result for each
  used-by.ts         what uses a role, environment or cookbook; null = unreadable
  activity.ts        ok/failing/offline/missing, from ohai_time + signing-activity.ts
                     (GET /_cinc/signing: cinc-server-ng only, so null is normal)
  promote.ts         pins a revision in a group; refuses if the pin has moved
  cookbook-file.ts   fetches file contents by the manifest's pre-signed URL: never
                     sign that request or take its URL from the browser
  auth.ts orgs.ts databags.ts members.ts readonly.ts acl.ts
    (auth.ts's authenticate() branches on AUTH_MODE: local /authenticate_user
     vs. lib/ldap/client.ts, below)
lib/ldap/client.ts   server-only LDAP client: search-then-bind (AUTH_MODE=ldap)
lib/config.ts        fail-fast zod env validation (getConfig)
lib/startup.ts       checks run by instrumentation.ts: exit on bad config, only
                     log what the Cinc server says (never exit on that)
lib/session.ts       stateless encrypted iron-session cookie (username only)
lib/guard.ts         currentUser() — redirects to /login in a Server Component
components/          AppShell, ResourceTable, ObjectEditor, JsonEditor, NewObjectForm, ui/*
deploy/helm/         chart; Dockerfile + scripts/smoke.sh at root
deploy/compose/      Docker Compose equivalent of the chart (keep in step)
```

Request path: client → route handler / server action → `lib/cinc` (sign with
webui key, set `X-Ops-UserId: <session user>` + `X-Ops-Request-Source: web`) →
Cinc server → ACL decision. The UI reacts to 200/403/404; a 403 means "no
permission" (it never substitutes its own check).

## Conventions

- **`lib/cinc/*` and `lib/session.ts` import `"server-only"`.** Never import them
  into a client component; go through a route handler or server action.
- **Object types follow the `nodes` reference** (`app/orgs/[org]/nodes/`): a
  per-kind `actions.ts` (`"use server"`) delegating to `makeResource` +
  `runAction`/`parseJsonObject`, list/detail/new pages, server actions bound with
  `.bind(null, org, name)` and passed to `ObjectEditor`/`NewObjectForm`.
- **Mutations return `{ ok: true } | { error: string }`** via `runAction`.
- **Every page inside an org opens with `PageHeader`**, with a `kind` for its
  icon. `components/ui/object-icon.tsx` has the one icon per kind of object, also
  used by the menu and ⌘K. Going back is the breadcrumb's job: no "← back" links.
- **Delete is the last item of the page's `ActionMenu`**, never a button of its
  own. Say what it does to other objects with `ObjectEditor`'s `inUse` or
  `deletion`.
- Health states use `<Badge status>`, which adds an icon to the color. Icons come
  from `lucide-react` and are `aria-hidden` beside text; don't repeat one icon on
  every row of a list. A list column that can't be read is left out, not shown as 0.
- v1 scope: organizations = create (`/new-organization`; the server decides
  who may); nodes/roles/environments/data bags/members & groups = CRUD;
  encrypted data bag values are labeled, never decrypted; nodes
  also compare, bulk tag/move/delete and bootstrap (`nodes/bootstrap`: a `cinc node bootstrap` command, or a
  paste-in script that is a byte-faithful port of cinc-cli's, pinned by
  `lib/bootstrap/__fixtures__`; the console creates only the client);
  permissions (object, container, org and user ACLs) = view + edit per permission;
  clients = create + delete + key management (no edit of the client
  object itself); user keys on /profile; cookbooks = view (manifest and
  file contents) + delete; policies = view, compare + delete (a version/revision
  or the whole object); policy groups = view + delete (unpin one policy, or the
  whole group) + promote (pin a revision the server already has,
  `lib/cinc/promote.ts`). Editing cookbook/policy content, cookbook uploads and
  pushing new revisions (`policy push`) are out of scope. `_default` environment is read-only.

## Dependency overrides

`pnpm-workspace.yaml`'s `overrides` forces patched versions of transitive
packages whose parent pins a vulnerable range. (The old `postcss` and `sharp`
overrides were dropped once `next` 16.4.4 pinned `postcss 8.5.23` and `sharp
^0.35.5` itself, and `undici` once `jsdom` moved to 8.x.) `minimatch` 10.x (eslint,
typescript-eslint; dev only) is lifted to `^11.0.25`, which has the same exports and only drops
Node 18. The 3.x copies inside eslint 9 (`@eslint/config-array`,
`@eslint/eslintrc`) are deliberately **not** overridden: 3.x's CommonJS export
is the callable `minimatch()` function and 11.x's is not, and the fix needs
eslint 10, which `eslint-config-next`'s react/import/jsx-a11y plugins don't
support yet. That leaves one moderate `pnpm audit` finding (GHSA-g3hv-75wg-m249,
a DoS from crafted glob patterns, which only come from our own lint config).

`vite` is a direct devDependency only so its version can be patched: it's a
peer of `vitest` and `@vitejs/plugin-react`, so `pnpm update` never moves it on
its own. Each override is scoped to the vulnerable range
(`"postcss@<8.5.18": ">=8.5.18"`), so it stops applying once upstream catches
up. Drop an entry when `next` bumps its own pin past the advisory; check with
`pnpm why <pkg>` and `pnpm audit`.

Note: pnpm 10 moved `overrides` (and other package-manager settings) out of
`package.json`'s `pnpm` key into `pnpm-workspace.yaml` — an override left in
`package.json` is silently ignored (`pnpm install` warns "no longer read")
rather than erroring, so it's easy to edit the wrong file without noticing.

## TypeScript 7, and 6 for linting

The project is on TypeScript 7, which `next build` type-checks with. But
typescript-eslint needs the TypeScript 6 API and refuses to load with 7, so
`eslint-config-next` lives in its own workspace package, `tools/eslint-config`,
where `typescript` is an alias for `@typescript/typescript6`. Don't alias it in
the root `package.json`: `next build` would silently type-check with 6. Once
typescript-eslint and `eslint-config-next` accept 7, move `eslint-config-next`
back to the root and delete the package.

## Accessibility

**We comply with [WCAG 2.2 level AA](https://www.w3.org/TR/WCAG22/) — treat it
as a hard requirement in everything we build, not a later polish pass.** A
feature is not done until it works with a keyboard and a screen reader. Concretely:

- Prefer semantic HTML and native controls (`<button>`, `<a>`, `<label htmlFor>`,
  `<dialog>`) before reaching for ARIA. Every interactive element must be
  keyboard-operable and have an accessible name.
- Never signal state by **color alone** — pair it with text or an icon (e.g.
  errors get an icon + `role="alert"`, not just red text).
- Keep focus **visible** and managed: trap focus in modals, restore it on close,
  and provide a skip-to-content link.
- Announce async status/errors via `role="alert"` or an `aria-live` region.
- Meet AA **contrast** (4.5:1 text, 3:1 UI/large text) and respect
  `prefers-reduced-motion`.
- New or changed UI should be checked against these before `make check` passes.

## Testing

- Vitest. Server-side tests (signing, client, actions, lib) need the **node
  environment** — add `// @vitest-environment node` at the top of the file.
- The signing **conformance test** pins byte-for-byte parity with `cinc-api`
  using `lib/cinc/__fixtures__/test_key.pem` (copied from `cinc-api/testdata`).
  Don't weaken it.
- Mock modules a `"use server"` file imports at load time with **`vi.hoisted`**
  (a bare `const` in a `vi.mock` factory hits a TDZ error).
- `server-only` is aliased to a stub in `vitest.config.ts` so server modules
  import under test.

## Configuration

Required env (validated at boot, fail-fast): `CINC_SERVER_URL`,
`CINC_WEBUI_KEY` (PEM), `SESSION_SECRET` (32+ chars). Each also takes a
`_FILE` variant (`CINC_WEBUI_KEY_FILE`, `SESSION_SECRET_FILE`); the inline value
wins if both are set, and `SESSION_SECRET_FILE` has one trailing newline
stripped (`echo secret > file`). Optional: `CINC_CA_CERT`,
`CINC_SSL_NO_VERIFY`, `SESSION_TTL_SECONDS`, `SESSION_COOKIE_SECURE`. See
`.env.example`.

## Security invariants

These are load-bearing — a change that breaks one is a vulnerability, not a bug.

- **Build every request path with `` cincPath`…` `` (`lib/cinc/path.ts`).** Names
  come from route params (Next decodes `%2F` into a real `/`) and from form
  fields, and the path is what we *sign* — an unchecked name aims a webui-signed
  request at an endpoint the UI never exposes, e.g. `/nodes/<name>/_acl`.
  `CincRequestOptions.path` is a branded type, so a plain string won't compile;
  `cincRequest` vets `org` and `user` itself.
- **A Server Action is a public endpoint and its parameter types are erased.**
  Validate/allowlist what you write (see `pickProfileFields` in
  `app/profile/actions.ts`) — never spread a caller's object onto a server record.
  Only `.bind(null, …)` arguments are protected (Next encrypts that closure).
- **Route handlers that mint or destroy a session call `isCrossSite`**
  (`lib/same-origin.ts`) and require `application/json`. SameSite=Lax stops a
  cross-site POST from *sending* the cookie but not from *obtaining* one, and
  `Request.json()` ignores Content-Type — that pair is login CSRF.
- **The session cookie's Secure flag comes from config, never from a request
  header.** `X-Forwarded-Proto`/`Referer` are attacker-supplied.
- **The CSP nonce lives in `proxy.ts` and needs dynamic rendering**, pinned by
  `export const dynamic = "force-dynamic"` in `app/layout.tsx`. A prerendered
  page ships scripts with no nonce and the browser refuses to run them.

Optional LDAP bind auth, opt-in via `AUTH_MODE=ldap` (default `local`):
`LDAP_URL`, `LDAP_BASE_DN`, `LDAP_BIND_DN`/`LDAP_BIND_PASSWORD[_FILE]`
(anonymous search bind if both are unset), `LDAP_USER_FILTER` (default
`(uid={{username}})`), `LDAP_SEARCH_TIMEOUT_MS`, `LDAP_TLS_NO_VERIFY`,
`LDAP_CA_CERT[_FILE]`. LDAP only replaces the password check — it never
provisions Cinc users. The submitted username must already exist as a Cinc
user object (impersonation is keyed by that username regardless of auth
method); a bind that succeeds against an unprovisioned username fails the
login with a distinct `auth.ldap_ok_no_chef_user` log line, not "bad
password".

## Local testing against cinc-server-ng

[`cinc-server-ng`](https://github.com/cinc-project/cinc-server-ng) (formerly
`cinc-zero`; checked out at `../cinc-server-ng`) speaks the Cinc API, supports
webui impersonation, and **enforces ACLs by default**. Get the binary from a
release (`scripts/e2e.sh` pins one) or `go build ./cmd/cinc-server-ng` in its
repo. Run it from that repo so `--state` finds its seeded fixture:

```bash
cinc-server-ng --state dev/test-repo --key-out /tmp/webui.pem   # admin key doubles as the webui key
```

Don't use its `make run-dev`: that passes `--no-auth`, which skips signature
verification and ACLs, so it proves nothing about the console's signing.

Point the console at it: `CINC_SERVER_URL=http://127.0.0.1:8889` (the default
`--addr`), `CINC_WEBUI_KEY=$(cat /tmp/webui.pem)`, then log in as
**tim / tim123** (acme org admin). `jack` is a plain `acme` member with no web
password; give him one to see the console's 403 handling.

Login requires a user **with a password** (cinc-server-ng stores passwords
out-of-band for `authenticate_user`). To mint another, or to set one, run `node
scripts/seed-user.mjs <name> <password>` with the same
`CINC_SERVER_URL`/`CINC_WEBUI_KEY` env, or `POST /users
{"name":"…","password":"…"}` signed via the webui key.

`make e2e` doesn't use `dev/test-repo`. It starts its own server from
`e2e/fixtures/state` (anna/anna123 admin, bob/bob123 member), so changes to
cinc-server-ng's dev fixture don't break it.

Design spec and implementation plan live in `docs/superpowers/`.

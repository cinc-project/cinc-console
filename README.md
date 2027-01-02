# cinc-console

A web console for a [Cinc](https://cinc.sh/) / Chef Infra Server. Browse and
edit the objects in your organizations — nodes, roles, environments, data bags,
members — from the browser, with the server enforcing each user's real
permissions.

## How it works

cinc-console uses the classic **webui-key impersonation** model. The console
holds the server's `webui_priv.pem`. Users log in with their server username and
password; every request the console then makes to the cinc server is signed with
the webui key while carrying the logged-in user's identity
(`X-Ops-Userid` + `X-Ops-Request-Source: web`). The server applies that user's
ACLs, so the console never decides permissions — a `403` from the server is what
gates editing in the UI, exactly as it would for `knife`.

- **Single Next.js app.** The webui key and all request signing run server-side
  only; the browser never sees the key or talks to the cinc server directly.
- **Stateless sessions.** The session is an encrypted cookie holding only the
  username, so the console scales to N replicas with no Redis or database.
- **v1.3 signing.** The signing module is a faithful port of the Go
  [`cinc-api`](https://github.com/cinc-project/cinc-api) implementation, pinned by a
  byte-for-byte conformance test.
- **Pluggable authentication.** Local login checks the password against the
  Cinc server's own `/authenticate_user` by default; optionally bind against
  an external directory instead (`AUTH_MODE=ldap`). Either way, the console
  still impersonates the same Cinc user object - LDAP only replaces the
  password check, it never provisions users.

## Finding problems

The Nodes page searches by name, environment, policy, platform, cookbook version,
any attribute, or a raw search query, and exports the result as CSV.

With [cinc-server-ng](https://github.com/cinc-project/cinc-server-ng), which
reports when each client last signed a request, the console also tells nodes
whose runs are probably failing (they reach the server but don't finish) from
nodes that are offline, and lists the clients still signing with SHA-1. The server
keeps those times in memory, so they start over when it restarts. Other servers
don't report them, and the console shows such nodes as "missing".

## Object scope

| Objects | Capability |
| --- | --- |
| Organizations | View + create, for people the server lets create them |
| Nodes | View + create / edit / delete, compare two + tag, move or delete many at once (ACL-gated) |
| Roles, Environments, Members & groups | View + create / edit / delete, see which nodes use a role or environment, compare two environments (ACL-gated) |
| Data bags (+ items) | View + create / edit / delete, see which values are encrypted (ACL-gated). Encrypted values can't be read or encrypted here: the console never has the secret |
| Clients | View + create + delete (ACL-gated) |
| Cookbooks | View recipes, dependencies, platforms, files and what uses each one + delete a version or the whole cookbook (ACL-gated) |
| Policies | View and compare revisions, see which nodes ran each + promote a revision to a policy group, delete a revision or the whole policy (ACL-gated) |
| Policy groups | View each group's pinned revisions and which nodes are behind + change the revision, remove a policy from a group or delete the group (ACL-gated) |

Editing cookbook or policy content, uploading cookbooks, and pushing new policy
revisions (that stays `cinc policy push` from a workstation) remain out of scope
for this version. Clients can be created and deleted but not edited (a client's
private key is shown once at creation and is never retrievable again).

## Configuration

| Variable | Required | Description |
| --- | --- | --- |
| `CINC_SERVER_URL` | yes | Root URL of the Cinc/Chef server, e.g. `https://chef.example.com`. No `/organizations/<org>` path: unlike a client's `chef_server_url`, the console covers every org and builds those paths itself. |
| `CINC_WEBUI_KEY` | conditional | Inline contents of `webui_priv.pem` (PEM). Required when `CINC_WEBUI_KEY_FILE` is not set. |
| `CINC_WEBUI_KEY_FILE` | conditional | Path to `webui_priv.pem`. Required when `CINC_WEBUI_KEY` is not set. |
| `SESSION_SECRET` | conditional | 32+ char secret used to encrypt the session cookie. Required when `SESSION_SECRET_FILE` is not set. |
| `SESSION_SECRET_FILE` | conditional | Path to a file holding the session secret (Docker/Compose secrets, Kubernetes secret volumes). One trailing newline is stripped, so `echo secret > file` works; the rest must be 32+ chars. Required when `SESSION_SECRET` is not set; `SESSION_SECRET` wins if both are set. |
| `CINC_CA_CERT` | no | Inline CA bundle (PEM) to trust a self-signed server |
| `CINC_CA_CERT_FILE` | no | Path to a CA bundle (PEM) to trust a self-signed server |
| `CINC_SSL_NO_VERIFY` | no | `true` to skip TLS verification (dev only) |
| `SESSION_TTL_SECONDS` | no | Session lifetime, default `28800` (8h) |
| `SESSION_COOKIE_SECURE` | no | `Secure` flag on the session cookie. Unset follows `NODE_ENV` (on in production); set to `false` only for a deliberate plain-HTTP deployment |
| `CHEF_VERSION` | no | API version header sent to the server, default `16.0.0` |
| `CINC_AUTH_ACTOR` | no | Globally-privileged actor (for example `pivotal`) used for `POST /authenticate_user` on servers that require global create permissions. Also lets the login page tell a refused webui key from a wrong password ([Troubleshooting](TROUBLESHOOTING.md#nobody-can-log-in)) |
| `AUTH_MODE` | no | `local` (default) or `ldap`. When `ldap`, see `LDAP_URL`/`LDAP_BASE_DN`/etc. in `.env.example` for the full set of directory-bind options |

The app validates these at boot and exits with a clear message if a value is
missing or invalid, or the webui key isn't a private key. It then checks the
Cinc server in the background and logs whether the connection, the certificate
and the key work ([Troubleshooting](TROUBLESHOOTING.md#checks-at-startup)). It
keeps running whatever that finds, and `/api/healthz` never depends on it. For local development, copy `.env.example` to `.env.local`
and fill in your environment-specific values.

## Install on a cinc-server-ng host

For a server installed from cinc-server-ng's `.deb` or `.rpm`, the console has
packages too. They use the server on the same machine without any configuration:

```bash
sudo apt install ./cinc-console_v<version>_linux_amd64.deb   # or dnf, with the .rpm
sudo systemctl enable --now cinc-console
```

See [docs/PACKAGES.md](docs/PACKAGES.md) for the download, HTTPS and settings.

## Deploy to Kubernetes

```bash
helm install cinc-console ./deploy/helm/cinc-console \
  --set cincServerUrl=https://chef.example.com \
  --set-file webuiKey=/etc/opscode/webui_priv.pem
```

`SESSION_SECRET` is generated automatically and preserved across upgrades. See
`deploy/helm/cinc-console/values.yaml` for all options (ingress, resources,
`existingSecret`, etc.) and `values-example.yaml` for a minimal config.

For developer-specific overrides, use a local values file layered last:

```bash
cp deploy/helm/cinc-console/values-local.example.yaml \
  deploy/helm/cinc-console/values-local.yaml

helm upgrade --install cinc-console deploy/helm/cinc-console \
  -f deploy/helm/cinc-console/values-local.yaml \
  --set cincServerUrl=https://chef.example.com \
  --set-file webuiKey=/etc/opscode/webui_priv.pem
```

`values-local.yaml` is gitignored so you can keep local dev settings (for
example `imagePullSecrets` or `nodeEnv`) without changing shared defaults.

## Deploy with Docker Compose

For a single host, `deploy/compose/` mirrors the chart with Docker Compose:
same hardening, secrets mounted as files, and an optional Caddy service for TLS.

```bash
cd deploy/compose
cp cinc-console.env.example cinc-console.env   # set CINC_SERVER_URL
# add secrets/webui_priv.pem and secrets/session_secret, see the README there
docker compose up -d                           # runs the published image
```

See [deploy/compose/README.md](deploy/compose/README.md) for secrets, TLS,
LDAP, building from the checkout, and the differences from the chart.

## Using cinc-server-ng

**Installed from the `.deb` or `.rpm`?** [Add the console's
package](docs/PACKAGES.md) on the same machine. To run the console elsewhere, give
it the `webui_priv.pem` the server generated in `/etc/cinc-server-ng/webui` (0.28.0
or later) and a copy of the server's certificate,
`/etc/cinc-server-ng/tls/server.crt`, as `CINC_CA_CERT_FILE`: the package
generates a self-signed one. The server's [install
guide](https://github.com/cinc-project/cinc-server-ng/blob/main/docs/INSTALL.md)
covers creating a user who can log in, and older servers.

**Running the binary yourself?**
[cinc-server-ng](https://github.com/cinc-project/cinc-server-ng) then trusts its
bootstrap admin (`pivotal`) key for webui impersonation, so the console would
have to hold the admin key. Give it a dedicated webui keypair instead. The server
only needs the public half, and the two keys can then be rotated separately.

```bash
openssl genrsa -traditional -out webui_priv.pem 2048
openssl rsa -in webui_priv.pem -pubout -out webui_pub.pem

# Server: trust the public key for X-Ops-Request-Source: web
cinc-server-ng --storage sqlite --db /data/cinc.db \
  --orgs myorg \
  --webui-key webui_pub.pem \
  --key-out pivotal.pem
```

- `--orgs` names the organizations to create. Without it you get one org
  called `acme`.
- `--key-out` writes the bootstrap superuser's (`pivotal`) private key. The
  server never returns that key over the API, and you need it for the steps
  below. On SQLite the key is persisted, so adding `--key-out` to a later
  start writes the same key again.

Give the console `webui_priv.pem` (`CINC_WEBUI_KEY_FILE`, the Helm chart's
`webuiKey`, or `secrets/webui_priv.pem` for Compose) and keep `webui_pub.pem`
with the server.

### The first console admin

A fresh cinc-server-ng has only `pivotal`, which has a key but no password, so
nobody can log in to the console yet. Sign as `pivotal` with the
[`cinc`](https://github.com/cinc-project/cinc-cli) CLI (a profile with
`client_name = "pivotal"`, `client_key` pointing at `pivotal.pem`, and
`cinc_server_url = "https://<server>/organizations/myorg"`), then create a user
with a password and make it an org admin:

```bash
cinc user create alice --email alice@example.com --password '...'
cinc org member add alice
cinc group member add admins alice
```

To let alice create users from the console (**Members → New user**), also make
her a server admin. Creating users needs that or the superuser; being an org
admin is not enough, and the form answers `forbidden`. cinc-server-ng's
equivalent of `chef-server-ctl grant-server-admin-permissions` is a superuser-only
route, called here with `knife raw` signed as `pivotal`:

```bash
knife raw -m PUT /_cinc/server_admins/alice
```

`CINC_AUTH_ACTOR` is optional here. The console checks passwords with
`POST /authenticate_user`, which cinc-server-ng answers for the superuser or
for any request signed with the webui key, so the user logging in can sign it.
The Compose and Helm default of `pivotal` works too, and is worth keeping: with
it, a console whose webui key the server refuses says so at login instead of
answering "invalid username or password".

### What still needs the CLI

The console signs every request as the logged-in user, and nobody logs in as
`pivotal`, so anything that only the superuser may do stays on the command
line:

- adding a user to an org directly (the console invites instead; the user
  accepts on the **Organizations** page)
- granting or revoking server admin (`/_cinc/server_admins`)

Uploading cookbooks and pushing Policyfiles are workstation tasks too
(`cinc cookbook upload`, `cinc policy push`); the console views, promotes and deletes
them.

### Bootstrapping nodes

`cinc node bootstrap` registers a node over SSH, signed with your own user key, and
needs no validator key.

To let nodes register themselves, use the key of the org's `<org>-validator`
client. `cinc org create <org> <full name> --filename <file>` saves it when it
creates the org. For an org created with `--orgs`, or if the key is lost, open
**Clients → `<org>-validator`** in the console and regenerate its `default` key.
The new private key is shown once, and the old one stops working.

For a local dev loop against cinc-server-ng, see
[TROUBLESHOOTING.md](TROUBLESHOOTING.md#testing-against-cinc-server-ng).

## Building images

Official images are published to GitHub Container Registry as
`ghcr.io/cinc-project/cinc-console` via the project's automated build/release
workflows. In most cases, use those images directly.

Build your own image when you need environment-specific behavior, such as:

- private npm registry access during build (`.npmrc` + token auth)
- custom code changes or local testing before release
- internal compliance requirements (for example org-specific scanning/signing)
- a specific platform strategy not covered by your current deployment flow

For standard builds with access to the public npm registry:

```bash
docker build -t cinc-console:local .
```

If your environment must use a private npm registry, create a local `.npmrc`
from `.npmrc.template`, set your registry/token, and pass it as a build secret:
`docker build --secret id=npmrc,src=.npmrc .` (`make docker-build` does this
when `.npmrc` exists). The token is never written to an image layer.

For complete build instructions (public vs private registry, token auth, and
cross-platform `buildx` examples), see [BUILD.md](BUILD.md).

To cut a release, see [RELEASING.md](RELEASING.md) — `make release-pr VERSION=0.5.0`
opens a PR that bumps every version reference, and merging it tags the release and
publishes the signed multi-arch image and the Linux packages.

## Development

```bash
pnpm install
cp .env.example .env.local   # fill in the variables above
pnpm dev                     # http://localhost:3000
pnpm test                    # unit tests (vitest)
pnpm build                   # production build
```

## Security

- The webui key is a powerful credential — it can act as any user. Keep it in a
  Kubernetes Secret (or `existingSecret`), never in the image or client bundle.
- Serve the console over TLS; the session cookie is `HttpOnly` + `Secure` in
  production (config-driven via `SESSION_COOKIE_SECURE`, never inferred from a
  request header).
- Authorization is always the cinc server's. The console pre-disables some
  controls as a convenience but never substitutes its own permission decisions.
- Login and logout are CSRF-guarded (reject cross-site requests, require
  `application/json`), every signed request path is built through a branded
  helper that rejects unsanitized names, and a Content-Security-Policy plus a
  standard set of security response headers apply to every route.

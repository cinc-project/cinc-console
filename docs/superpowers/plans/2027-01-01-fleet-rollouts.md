# Fleet rollouts implementation plan

**Goal:** Build the four features in the spec, each usable on its own.

**Architecture:** Pure logic in `lib/cinc/*` (no I/O, unit-tested), thin
server-only fetchers beside it, server pages that degrade per read, and small
client components for interaction.

**Tech stack:** Next.js 16, TypeScript 7, Tailwind 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2027-01-01-fleet-rollouts-design.md`

## Global constraints

- Build request paths with `cincPath`; treat Server Action arguments as untrusted.
- Say "Cinc". WCAG 2.2 AA. No new runtime dependencies.
- Mutations return `{ ok: true } | { error }`; promotion adds `{ conflict }`.

## Review focus

- A lock missing `cookbook_locks`, attributes or run lists must render as empty.
- A group pinning a deleted revision must explain itself, not crash.
- A pin that moved while the dialog was open must not be overwritten.
- No signing route (404 or 403) must leave every page as it is today.
- Hostile names, CSV cells and manifest URLs must not reach somewhere new.

## Tasks

- [x] **1. Lock parsing and comparison:** `lib/cinc/policy-lock.ts`
      (`parsePolicyLock`, `compareLocks`, `flattenAttributes`).
- [x] **2. Rollout state:** `lib/cinc/rollout.ts` (`rolloutFor`, `revisionUse`),
      `lib/cinc/signing-activity.ts` (`fetchSigning`, `contactOf`), and
      `listPolicyNodes` / `listPolicyGroupNodes` returning revision and check-in.
- [x] **3. Policy pages:** policy page, `revisions/[revision]`, `compare`,
      policy group page.
- [x] **4. Promotion:** `lib/cinc/promote.ts`, `promoteAction`, dialog, conflict state.
- [x] **5. Failing or offline:** `fleet.ts` stats, dashboard, node page, clients page.
- [x] **6. Node search:** `lib/node-query.ts`, `/nodes` page, CSV route.
- [x] **7. Cookbooks:** contents page and file reader; run list picker in all three editors.
- [x] **8. Docs and e2e:** `CLAUDE.md`, `README.md`, Playwright with axe and 320 px reflow.

Each task is test first. Run `make check` and `make e2e` at the end.

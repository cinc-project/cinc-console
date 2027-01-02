# Policy rollouts, failing nodes, node search and cookbook contents

Status: approved 2027-01-01.

## Why

The console shows what is stored on the server, but not whether a change
reached the fleet. Someone rolling out a policy can't see what a revision
contains, what differs between two groups, which nodes are still on the old
revision, or why. Everything here uses server APIs that already exist.

## Goals

1. **Policy rollouts.** See where each revision runs, read a revision, compare
   two, find the nodes behind, and promote a revision to a group.
2. **Failing or offline.** Split "Missing" into nodes that reach the server but
   don't finish a run, and nodes that are silent.
3. **Node search.** Filters or raw search syntax over the whole fleet, kept in
   the URL, with CSV export.
4. **Cookbooks.** Read recipes, dependencies and source; pick recipes and roles
   when editing a run list.

Non-goals: editing or uploading cookbooks, editing policy contents, creating a
policy group, showing run errors (the server doesn't store them).

## Approaches

- *Roll out from the browser by sending the revision body.* Rejected: a Server
  Action is a public endpoint, so the body could be anything.
- *Roll out by naming a revision* (chosen): the action takes group, policy,
  revision and the pin the user was looking at. The server-side code re-reads
  the pin, stops if it moved, fetches the revision and PUTs it.
- *Store rollout history in the console.* Rejected: the console is stateless.

## Rules

- **Rollout state.** A node is *on* the pin when `policy_revision` equals it.
  The client saves that only after a successful run, so a failing node keeps
  its old value. A node behind is *Runs likely failing*, *Offline*, or *Waiting
  for next run*.
- **Failing.** The client signed a request in the last 12 hours, at least 2 hours
  after its last check-in, or it signed one and never checked in. This is an inference, so copy
  says "likely". A node that signed its first request under 2 hours ago can't
  be told apart from one that is mid-bootstrap, so it reads as failing too.
- **Offline.** No check-in for 12 hours and no such contact, once the server has
  been recording for 12 hours. Before that, or without the signing route
  (`GET /_cinc/signing`, cinc-server-ng only; 403 and 404 both count as
  without), the node is *Missing*, as today.
- **Promotion** needs update on both the group and the policy. The server
  decides; a 403 is explained. There is no conditional write, so a change landing
  between the re-read and the PUT is not caught.
- **Order of revisions.** The server keeps no push dates: pinned first, then
  those nodes last ran, then unused.
- **Search.** The query goes in the query string, never the signed path. Values
  from filters are escaped. Status is computed by the console, then narrows the
  server's results.
- **CSV.** Node data is written by clients: a cell starting with `=`, `+`, `-`,
  `@`, tab or CR is prefixed with `'`.
- **Cookbook files.** The console server fetches them, only from a URL in the
  manifest the user could read, unsigned, without following redirects, up to
  256 KB. The browser names a file by path and never sees the URL.

## Accessibility

WCAG 2.2 AA. State is words plus an icon. Tables scroll inside their own box and
the page reflows at 320 px. Menus and the run list picker follow the ARIA
combobox/listbox patterns. Async results are announced.

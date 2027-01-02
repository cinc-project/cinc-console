"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { IconWarning } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import {
  buildQuery,
  chipLabel,
  chipValue,
  searchParamsOf,
  type NodeFilter,
  type NodeSearch as Search,
} from "@/lib/node-query";
import { deletedNames } from "@/lib/bulk-nodes";
import type { NodeSearchResult } from "@/lib/cinc/search-nodes";
import { AddFilter } from "./add-filter";
import { BulkOutcome } from "./bulk-outcome";
import { NodeResults } from "./node-results";
import { useBulkRun, type RunBatch } from "./use-bulk-run";

const TYPING_PAUSE_MS = 300;
type Found = Extract<NodeSearchResult, { nodes: unknown }>;

function ModeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "px-3.5 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-link",
        active
          ? "bg-primary font-medium text-primary-foreground"
          : "text-muted-strong hover:text-text",
      )}
    >
      {children}
    </button>
  );
}

/**
 * The node search. Its state is the URL, so a search can be shared and
 * reloaded: every change navigates, and the server runs the search. Results
 * from the last search that worked stay up while a query is being fixed.
 */
export function NodeSearch({
  search,
  result,
  generatedAt,
  basePath,
  loadChoices,
  loadClientNames,
  runBatch,
}: {
  /** Must be the search the URL asks for; `result` is its answer. */
  search: Search;
  result: Found | { invalid: true };
  generatedAt: number;
  basePath: string;
  loadChoices: (key: string) => Promise<string[]>;
  loadClientNames: () => Promise<string[] | null>;
  /** Changes one batch of nodes. */
  runBatch: RunBatch;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sort = useSearchParams().get("sort");
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const { run, start, dismiss } = useBulkRun(runBatch);
  const queryMode = search.query !== null;
  const invalid = "invalid" in result;

  // Kept in state as well as read from props, for when the next answer is
  // "invalid query".
  const [lastGood, setLastGood] = useState<Found | null>(invalid ? null : result);
  if (!invalid && result !== lastGood) setLastGood(result);
  const found = invalid ? lastGood : result;
  const deleted = run ? deletedNames(run.op, run.results) : null;
  const left = found?.nodes.filter((n) => !deleted?.has(n.name)) ?? [];
  const shown = found && {
    nodes: left,
    total: found.total === null ? null : found.total - (found.nodes.length - left.length),
  };

  const [box, setBox] = useState(search.query ?? search.text);
  // The filters a query was built from, so going back before editing restores them.
  const [builtFrom, setBuiltFrom] = useState<{ query: string; search: Search } | null>(null);

  const url = searchParamsOf(search);
  const [boxFor, setBoxFor] = useState(url);
  // Back and forward change the search without going through the box.
  if (boxFor !== url) {
    setBoxFor(url);
    const current = search.query ?? search.text;
    if (box.trim() !== current.trim()) setBox(current);
  }

  function go(next: Search, how: "push" | "replace" = "push") {
    const params = new URLSearchParams(searchParamsOf(next));
    if (sort) params.set("sort", sort);
    const q = params.toString();
    startTransition(() => {
      router[how](q ? `${pathname}?${q}` : pathname, { scroll: false });
    });
  }

  // Filter mode searches as you type; a query waits for Enter, since half of
  // one is usually invalid.
  const typed = useRef(false);
  useEffect(() => {
    if (queryMode || !typed.current) return;
    const id = setTimeout(() => {
      typed.current = false;
      go({ ...search, text: box }, "replace");
    }, TYPING_PAUSE_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only typing starts it
  }, [box]);

  function toQuery() {
    if (queryMode) return;
    const from = { ...search, text: box };
    const built = buildQuery(from.text, from.filters);
    const query = built === "*:*" ? "" : built;
    typed.current = false;
    setBuiltFrom({ query, search: from });
    setBox(query);
    go({ text: "", query, filters: from.filters.filter((f) => f.key === "status") });
    inputRef.current?.focus();
  }

  function toFilters() {
    if (!queryMode) return;
    const back =
      builtFrom && builtFrom.query === box
        ? builtFrom.search
        : { text: "", query: null, filters: search.filters };
    setBox(back.text);
    go(back);
    inputRef.current?.focus();
  }

  function remove(f: NodeFilter) {
    go({ ...search, filters: search.filters.filter((x) => x !== f) });
    inputRef.current?.focus(); // the chip's button is about to disappear
  }

  const chips = search.filters;
  const narrowed = chips.length > 0 || search.text !== "" || Boolean(search.query);
  return (
    <div className="space-y-4">
      {run && (
        <BulkOutcome
          run={run}
          onRetry={(names) => start(names, run.op)}
          onDismiss={() => {
            dismiss();
            inputRef.current?.focus(); // the button is about to disappear
          }}
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <form
          className="min-w-0 flex-1 basis-60"
          onSubmit={(e) => {
            e.preventDefault();
            typed.current = false;
            go(queryMode ? { ...search, query: box } : { ...search, text: box });
          }}
        >
          <SearchInput
            ref={inputRef}
            type="search"
            aria-label={queryMode ? "Search query" : "Name or IP address"}
            placeholder={queryMode ? "Every node. Try platform:ubuntu" : "Name or IP address"}
            value={box}
            onChange={(e) => {
              typed.current = true;
              setBox(e.target.value);
            }}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={invalid ? "query-error" : queryMode ? "query-hint" : undefined}
            inputClassName={cn("py-2.5", queryMode && "font-mono", invalid && "border-danger")}
          />
        </form>
        <div
          role="group"
          aria-label="Search with"
          className="flex overflow-hidden rounded-md border border-control"
        >
          <ModeButton active={!queryMode} onClick={toFilters}>
            Filters
          </ModeButton>
          <ModeButton active={queryMode} onClick={toQuery}>
            Query
          </ModeButton>
        </div>
      </div>

      {queryMode &&
        (invalid ? (
          <div className="space-y-3 text-sm">
            <p id="query-error" role="alert" className="flex items-center gap-2 text-danger-soft">
              <span aria-hidden="true">
                <IconWarning />
              </span>
              The server couldn&apos;t read this query. Check for a missing bracket or quote.
            </p>
            {shown && <p className="text-muted">Your last results are still below.</p>}
          </div>
        ) : (
          <p id="query-hint" className="text-sm text-muted">
            The same syntax as <span className="text-text">cinc search node</span>. Nested
            attributes join with underscores.
          </p>
        ))}

      {(!queryMode || chips.length > 0) && (
        <div className="relative flex flex-wrap items-center gap-2">
          {chips.length > 0 && (
            <ul aria-label="Filters" className="contents">
              {chips.map((f) => (
                <li
                  key={`${f.key}:${f.value}`}
                  className="flex items-center rounded-md min-h-10 border border-control bg-surface-2 py-1 pl-3 pr-1.5 text-sm"
                >
                  <span className="text-muted-strong">{chipLabel(f.key)}</span>
                  <span className="ml-1.5 break-all font-mono">{chipValue(f)}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${chipLabel(f.key)} ${chipValue(f)}`}
                    onClick={() => remove(f)}
                    className="ml-1.5 flex h-7 w-7 items-center justify-center rounded text-muted-strong hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link"
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!queryMode && (
            <AddFilter
              loadChoices={loadChoices}
              onAdd={(f) => {
                if (chips.some((c) => c.key === f.key && c.value === f.value)) return;
                go({ ...search, text: box, filters: [...chips, f] });
              }}
            />
          )}
          {narrowed && (
            <Button
              variant="link"
              onClick={() => {
                typed.current = false;
                setBox("");
                go({ text: "", filters: [], query: queryMode ? "" : null });
                inputRef.current?.focus();
              }}
            >
              Clear all
            </Button>
          )}
        </div>
      )}

      {shown && (
        <NodeResults
          // A new search starts at its first page.
          key={invalid ? "last" : url}
          nodes={shown.nodes}
          total={shown.total}
          basePath={basePath}
          generatedAt={generatedAt}
          pending={pending}
          showCount={!invalid}
          bulk={run?.running ? undefined : { loadChoices, loadClientNames, onRun: start }}
        />
      )}
    </div>
  );
}

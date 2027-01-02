import { requireUser, Unauthorized } from "@/lib/session";
import { nowMs } from "@/lib/cinc/client";
import { nodesCsv, searchNodes } from "@/lib/cinc/search-nodes";
import { explainRead } from "@/lib/cinc/safe-get";
import { parseSearch } from "@/lib/node-query";

const text = (body: string, status: number) =>
  new Response(body, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });

/** The node search as a CSV download. Takes the same parameters as /nodes. */
export async function GET(req: Request, { params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  let user: string;
  try {
    user = await requireUser();
  } catch (e) {
    if (e instanceof Unauthorized) return text("Sign in first.", 401);
    throw e;
  }
  const query = new URL(req.url).searchParams;
  const search = parseSearch({
    name: query.get("name") ?? undefined,
    query: query.get("query") ?? undefined,
    f: query.getAll("f"),
  });
  const res = await searchNodes(user, org, search, nowMs());
  if ("invalid" in res) return text("The server couldn't read this query.", 400);
  if ("error" in res) return text(explainRead(res.error), res.error === "forbidden" ? 403 : 502);
  return new Response(nodesCsv(res.nodes), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="nodes.csv"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

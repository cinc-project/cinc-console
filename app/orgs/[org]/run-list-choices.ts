"use server";

import { requireUser } from "@/lib/session";
import { runListChoices, type RunListChoice } from "@/lib/cinc/run-list-choices";

/** Suggestions for a run list editor. The page binds `org`. */
export async function loadRunListChoices(
  org: string,
  environment: string,
): Promise<RunListChoice[]> {
  const user = await requireUser();
  if (typeof environment !== "string" || !environment) return [];
  return runListChoices(user, org, environment);
}

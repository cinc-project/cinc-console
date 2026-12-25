// What the console checks when it starts (instrumentation.ts).
//
// Two halves, treated differently on purpose. checkConfig looks only at the
// console's own settings: a failure can't fix itself, so the process exits.
// checkServer asks the Cinc server, which may be down, still starting, or about
// to be given the right key: it only ever logs. Exiting there would turn a
// server outage into a console crash loop.
import "server-only";
import { createPrivateKey } from "node:crypto";
import { getConfig } from "./config";
import { log } from "./log";
import { cincRequest } from "./cinc/client";
import { isCincError, serverReason } from "./cinc/errors";
import { cincPath, isUnsafePathError } from "./cinc/path";

/** About four minutes in all, then the check gives up. */
export const RETRY_DELAYS_MS = [2, 5, 10, 20, 30, 60, 60, 60].map((s) => s * 1000);
const REQUEST_TIMEOUT_MS = 10_000;

/** Whether the console's own settings are usable; logs why when they aren't. */
export function checkConfig(): boolean {
  let webuiKey: string;
  try {
    webuiKey = getConfig().webuiKey;
  } catch (e) {
    log.error("startup.config_invalid", { reason: (e as Error).message });
    return false;
  }
  try {
    createPrivateKey(webuiKey);
  } catch {
    // The parser's message is left out: nothing derived from the key is logged.
    log.error("startup.config_invalid", {
      reason:
        "CINC_WEBUI_KEY (or the file CINC_WEBUI_KEY_FILE names) isn't an unencrypted PEM private key. The console needs the private half of the server's webui key.",
    });
    return false;
  }
  return true;
}

type Outcome = {
  level: "info" | "warn" | "error";
  event: string;
  reason?: string;
  fix?: string;
  /** Worth asking again: the server may recover without a change here. */
  retry?: boolean;
};

/**
 * Ask the server, signed with the webui key, for the actor's own user record.
 * Any answer that got past the signature check shows the key works.
 */
async function probe(actor: string, actorConfigured: boolean): Promise<Outcome> {
  try {
    await cincRequest({
      user: actor,
      method: "GET",
      path: cincPath`/users/${actor}`,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return { level: "info", event: "startup.server_ok" };
  } catch (e) {
    if (isUnsafePathError(e)) {
      return {
        level: "error",
        event: "startup.check_failed",
        reason: "invalid user name",
        fix: "CINC_AUTH_ACTOR isn't a usable user name. Set it to an existing user (usually pivotal), or unset it.",
      };
    }
    return isCincError(e) ? refusal(e.status, e.body, actor, actorConfigured) : unreachable(e);
  }
}

function refusal(
  status: number,
  body: unknown,
  actor: string,
  actorConfigured: boolean,
): Outcome {
  if (status === 403) return { level: "info", event: "startup.server_ok" };
  const reason = `HTTP ${status}`;
  if (status >= 500) {
    return {
      level: "warn",
      event: "startup.server_unavailable",
      reason,
      fix: "The Cinc server, or a proxy in front of it, isn't ready. Check its log if this lasts.",
      retry: true,
    };
  }
  const said = serverReason(body) ?? "";
  if (status === 401 && said.endsWith("Synchronize the clock on your host.")) {
    return {
      level: "error",
      event: "startup.clock_refused",
      reason,
      fix: "This host's clock and the Cinc server's differ too much, so nobody can log in. Synchronize both.",
    };
  }
  if (status === 401) {
    const { pathname } = new URL(getConfig().serverUrl);
    const path =
      pathname === "/"
        ? ""
        : `CINC_SERVER_URL has a path (${pathname}), which the signature doesn't cover: use the server's root URL, without /organizations/<org>. Otherwise: `;
    return {
      // Without CINC_AUTH_ACTOR the actor is a guess, so this proves less.
      level: actorConfigured ? "error" : "warn",
      event: "startup.key_refused",
      reason,
      fix: `${path}The console's webui key isn't the one the server trusts, or the server has no user "${actor}"${actorConfigured ? " (CINC_AUTH_ACTOR)" : " (assumed, as CINC_AUTH_ACTOR isn't set)"}. If it's the key, nobody can log in: set CINC_WEBUI_KEY or CINC_WEBUI_KEY_FILE to the private half of the server's webui key and restart. On cinc-server-ng that is the pair passed as --webui-key, or pivotal's key without that flag.`,
    };
  }
  return {
    level: "error",
    event: "startup.unexpected_answer",
    reason,
    fix: "This doesn't look like a Cinc server. CINC_SERVER_URL must be its root URL, without /organizations/<org>.",
  };
}

function unreachable(e: unknown): Outcome {
  // fetch() says only "fetch failed"; the cause carries the reason.
  const cause = (e as { cause?: { code?: unknown } }).cause;
  const code = typeof cause?.code === "string" ? cause.code : (e as Error).name;
  const tls = (fix: string): Outcome => ({
    level: "warn",
    event: "startup.tls_untrusted",
    reason: code,
    fix,
    retry: true,
  });
  if (code === "ERR_TLS_CERT_ALTNAME_INVALID") {
    return tls("The server's certificate is for another name. Use a name it covers in CINC_SERVER_URL.");
  }
  if (code === "CERT_HAS_EXPIRED" || code === "CERT_NOT_YET_VALID") {
    return tls("The server's certificate is outside its validity dates. Renew it, or check this host's clock.");
  }
  if (/SELF_SIGNED|UNABLE_TO_(VERIFY|GET_ISSUER)|CERT_UNTRUSTED/.test(code)) {
    return tls(
      "The console doesn't trust the server's certificate. Set CINC_CA_CERT or CINC_CA_CERT_FILE to its CA, or to the certificate itself if it is self-signed.",
    );
  }
  return {
    level: "warn",
    event: "startup.server_unreachable",
    reason: code,
    fix: "Check CINC_SERVER_URL, and that the Cinc server is running and reachable from this host.",
    retry: true,
  };
}

function wait(ms: number): Promise<void> {
  // unref: a pending retry must not hold up shutdown.
  return new Promise((resolve) => setTimeout(resolve, ms).unref());
}

/** Check the server and the key against it. Logs what it finds; never throws. */
export async function checkServer(sleep: (ms: number) => Promise<void> = wait): Promise<void> {
  const { serverUrl: server, authActor } = getConfig();
  const actor = authActor ?? "pivotal";
  let last = "";
  for (let attempt = 0; ; attempt++) {
    const { level, event, reason, fix, retry } = await probe(
      actor,
      authActor !== undefined,
    );
    const giveUp = retry && attempt === RETRY_DELAYS_MS.length;
    if (giveUp) {
      log.error("startup.gave_up", { server, reason, fix });
      return;
    }
    // One line per distinct problem, not one per attempt.
    if (`${event} ${reason}` !== last) {
      log[level](event, reason ? { server, actor, reason, fix } : { server });
      last = `${event} ${reason}`;
    }
    if (!retry) return;
    await sleep(RETRY_DELAYS_MS[attempt]);
  }
}

/** Exit on unusable settings; otherwise check the server in the background. */
export function runStartupChecks(): void {
  if (!checkConfig()) process.exit(1);
  // Not awaited: the console must come up, and /api/healthz answer, whatever
  // state the Cinc server is in.
  void checkServer();
}

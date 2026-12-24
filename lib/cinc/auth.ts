import "server-only";
import { cincRequest } from "./client";
import { cincPath } from "./path";
import { isCincError, serverReason } from "./errors";
import { getUser } from "./users";
import { getConfig } from "../config";
import { ldapBind, LdapAuthError } from "../ldap/client";
import { log } from "../log";

export type AuthUser = {
  username: string;
  display_name?: string;
  [k: string]: unknown;
};

/**
 * The server refused the console itself, so the user's password was never
 * checked. Its message is for the log; the browser gets a fixed one.
 */
export class ConsoleRefusedError extends Error {
  constructor(public reason: "signature" | "clock") {
    super(`the cinc server refused the console's own request (${reason})`);
    this.name = "ConsoleRefusedError";
  }
}

/**
 * Why a 401 from POST /authenticate_user was about the request's signature, or
 * null when it was about the password (or says nothing we know).
 *
 * Both servers check the signature before the endpoint runs, and word the two
 * refusals differently: "Failed to authenticate: Username and password
 * incorrect" comes from the endpoint, the texts below from the signature check
 * ("Invalid signature" only from erchef). Text we don't recognize counts as a
 * wrong password, the answer every 401 used to get. The patterns are anchored
 * because the messages quote the signer, which can be the submitted username.
 */
function signatureRefusal(body: unknown, signer: string): "signature" | "clock" | null {
  const said = serverReason(body) ?? "";
  if (said === `Failed to authenticate as ${signer}. Synchronize the clock on your host.`) {
    return "clock";
  }
  if (/^(Failed to authenticate as '|Invalid signature for user or client ')/.test(said)) {
    return "signature";
  }
  return null;
}

/**
 * Validate a username/password against the server by signing a top-level
 * POST /authenticate_user with the webui key. Returns the authenticated user
 * (the endpoint echoes the user record, including display_name) on success,
 * null on bad credentials (401), throws ConsoleRefusedError when the 401 is
 * the console's own fault, and rethrows anything else.
 *
 * /authenticate_user is a global (non-org) endpoint. Its ACL typically only
 * grants "create" to globally-privileged actors (e.g. pivotal). Org-level
 * users — even org admins — do not have global create permission and will
 * receive 403. CINC_AUTH_ACTOR must be set to a globally-privileged actor
 * (e.g. "pivotal") so the webui-signed request is accepted.
 */
export async function authenticateUser(
  username: string,
  password: string,
): Promise<AuthUser | null> {
  // The signing actor (X-Ops-UserId) must have global "create" on
  // /authenticate_user. Org-level users won't have this; use authActor
  // (e.g. "pivotal") when configured, otherwise fall back to the user's
  // own name (works on servers that grant broader global permissions).
  const { authActor } = getConfig();
  const signingUser = authActor ?? username;

  try {
    const res = await cincRequest<{ user?: AuthUser }>({
      user: signingUser,
      onBehalfOf: username,
      method: "POST",
      path: cincPath`/authenticate_user`,
      body: { username, password },
    });
    return res?.user ?? { username };
  } catch (e) {
    if (!isCincError(e) || e.status !== 401) throw e;
    const refusal = signatureRefusal(e.body, signingUser);
    if (!refusal) return null;
    if (refusal === "signature" && !authActor) {
      // The submitted username signed the request, so the server may simply not
      // know it. Telling the browser would reveal which usernames exist.
      log.warn("login.signature_refused", {
        user: username,
        hint: "Either this user doesn't exist, or the console's webui key isn't the one the server trusts. If nobody can log in, it's the key. Set CINC_AUTH_ACTOR (usually pivotal) to tell the two apart.",
      });
      return null;
    }
    log.error("login.console_refused", {
      actor: signingUser,
      reason: refusal,
      fix:
        refusal === "clock"
          ? "This host's clock and the Cinc server's differ too much. Synchronize both."
          : `The console's webui key isn't the one the server trusts, or the server has no user "${signingUser}" (CINC_AUTH_ACTOR). Give the console the private half of the server's webui key (CINC_WEBUI_KEY or CINC_WEBUI_KEY_FILE) and restart it. On cinc-server-ng that is the pair passed as --webui-key, or pivotal's key without that flag.`,
    });
    throw new ConsoleRefusedError(refusal);
  }
}

export type AuthResult = { username: string; displayName?: string };

/**
 * Verify credentials and return the identity to put in the session, or null
 * on any authentication failure. Branches on AUTH_MODE:
 *
 * - "local" (default): delegates to authenticateUser() above, unchanged.
 * - "ldap": binds against the configured directory (lib/ldap/client.ts) to
 *   prove the password, then looks up the Cinc user record for display_name.
 *   LDAP never provisions Cinc users — a successful bind for a username with
 *   no matching Cinc user object fails the login (there's no ACL target to
 *   impersonate), logged distinctly from a bad password so operators can
 *   tell a provisioning gap apart from a mistyped password or a directory
 *   outage.
 */
export async function authenticate(
  username: string,
  password: string,
): Promise<AuthResult | null> {
  const { authMode } = getConfig();

  if (authMode !== "ldap") {
    const authUser = await authenticateUser(username, password);
    return authUser ? { username, displayName: authUser.display_name || username } : null;
  }

  try {
    await ldapBind(username, password);
  } catch (e) {
    if (!(e instanceof LdapAuthError)) throw e;
    if (e.reason === "connection_error") {
      log.error("auth.ldap_unavailable", { user: username, reason: e.message });
    } else {
      log.warn("auth.ldap_failed", { user: username, reason: e.reason });
    }
    return null;
  }

  // LDAP proved the identity; Cinc ACLs are keyed by the Cinc user object.
  // getUser signs as the target username itself (self-read), same as any
  // other resource call — the server's own ACLs decide, the console doesn't
  // second-guess it.
  try {
    const chefUser = await getUser(username);
    return { username, displayName: chefUser.display_name || username };
  } catch (e) {
    if (isCincError(e) && e.notFound) {
      log.error("auth.ldap_ok_no_chef_user", { user: username });
      return null; // fail closed — no session for an identity with no ACL target
    }
    throw e; // real backend errors (403/500) are not "login failed"
  }
}

// PHI console redaction (active only on PHI deployments) — imported first
// so any module using these builders gets the shim before handlers run.
import "./phiLogging";
import { getAuthUserId } from "@convex-dev/auth/server";
import { internalQueryGeneric } from "convex/server";
import { v } from "convex/values";
import {
  customAction,
  customCtx,
  customMutation,
  customQuery,
} from "convex-helpers/server/customFunctions";
import { internal } from "./_generated/api";
import { action, mutation, query } from "./_generated/server";

export async function authenticatedContext(
  ctx: Parameters<typeof getAuthUserId>[0],
) {
  const userId = await getAuthUserId(ctx);
  if (!userId) {
    throw new Error("Not authenticated");
  }
  return { userId };
}

type SessionContext = Parameters<typeof getAuthUserId>[0] & {
  db?: {
    normalizeId: (table: "authSessions", id: string) => string | null;
    get: (id: never) => Promise<unknown>;
  };
  runQuery?: (query: never, args: Record<string, never>) => Promise<unknown>;
};

/** The session id Convex Auth writes into the JWT subject (`userId|sessionId`). */
export async function authSessionIdOf(
  ctx: Parameters<typeof getAuthUserId>[0],
): Promise<string | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) return null;
  const [, sessionId] = identity.subject.split("|");
  return sessionId || null;
}

/**
 * A signed JWT outlives the session row it was issued for: Convex Auth checks
 * only its signature and expiry. When Viktor ends a member's sessions in this
 * Space (`viktorMembership:revokeViktorUserSessions`, run by the backend once
 * the member is no longer admitted), their session rows are deleted, so a call
 * whose session row is gone is refused here instead of working on until the
 * JWT expires (up to 7 days, `configuredJwtDurationMs`). A context with no
 * identity reader, or with neither a database nor `runQuery`, reads no session.
 */
async function sessionStillLive(ctx: SessionContext): Promise<boolean> {
  if (typeof ctx.auth?.getUserIdentity !== "function") return true;
  if (ctx.db !== undefined) {
    const raw = await authSessionIdOf(ctx);
    const sessionId =
      raw === null ? null : ctx.db.normalizeId("authSessions", raw);
    return (
      sessionId !== null && (await ctx.db.get(sessionId as never)) !== null
    );
  }
  if (ctx.runQuery !== undefined) {
    const live = await ctx.runQuery(
      internal.functions.authSessionIsLive as never,
      {},
    );
    return live === true;
  }
  return true;
}

/**
 * For actions, which hold no database: is the caller's session row still
 * there? It lives here, beside the builders that call it, so a Space that kept
 * an older, customised `viktorMembership.ts` at a template upgrade still has
 * it. Both internal queries in this file use `internalQueryGeneric` (what the
 * generated `internalQuery` is) so the starters' own server mocks, which list
 * only the builders main's `functions.ts` imports, keep loading this file.
 */
export const authSessionIsLive = internalQueryGeneric({
  args: {},
  returns: v.boolean(),
  handler: async (ctx): Promise<boolean> => {
    const raw = await authSessionIdOf(ctx);
    const sessionId =
      raw === null ? null : ctx.db.normalizeId("authSessions", raw);
    return sessionId !== null && (await ctx.db.get(sessionId)) !== null;
  },
});

/**
 * The builders below also refuse a call whose session row is gone. The billed
 * tool wrappers call `authenticatedContext` directly and ask Viktor about the
 * member on every call instead (`viktorToolAccess.ts`).
 *
 * One function may set `answersEndedSession: true` in its own definition (not
 * an argument a caller sends): the membership recheck
 * (`viktorMembership:recheck`), whose handler answers an ended session with
 * `denied` so an open tab signs out; it reads the session row itself.
 */
async function liveSessionContext(
  ctx: SessionContext,
  extra: { answersEndedSession?: true },
) {
  const authenticated = await authenticatedContext(ctx);
  if (extra?.answersEndedSession === true) return authenticated;
  if (!(await sessionStillLive(ctx))) {
    throw new Error("Not authenticated");
  }
  return authenticated;
}

/**
 * Public Convex functions that require a signed-in user.
 *
 * Use these builders for app-facing functions in authenticated Spaces.
 * `ctx.userId` is derived from the verified Convex Auth session.
 */
export const authenticatedQuery = customQuery(
  query,
  customCtx(liveSessionContext),
);

export const authenticatedMutation = customMutation(
  mutation,
  customCtx(liveSessionContext),
);

export const authenticatedAction = customAction(
  action,
  customCtx(liveSessionContext),
);

/**
 * Asked by the backend right after it ends a member's sessions here: this
 * function exists only beside the builders above, which refuse a call whose
 * session row is gone. A Space that kept an older, customised `functions.ts`
 * at a template upgrade has no such function, so Viktor records that revoke
 * as not enforced (the leaver's signed JWT works until it expires) instead of
 * ended. `viktorUserId` is the member just revoked; it is not read.
 */
export const sessionRowsEnforced = internalQueryGeneric({
  args: { viktorUserId: v.string() },
  returns: v.object({ status: v.literal("enforced") }),
  handler: async () => ({ status: "enforced" as const }),
});

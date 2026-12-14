// An app whose email/password users are meant to spend the owner's credits
// opts in explicitly, per function, in its own code:
//
//   const passwordUserToolAction = makeBilledToolAction({
//     allowPasswordAccounts: true,
//   });
import "./phiLogging";
import type { GenericDatabaseReader, GenericDataModel } from "convex/server";
import { ConvexError, v } from "convex/values";
import { customAction, customCtx } from "convex-helpers/server/customFunctions";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { type ActionCtx, action, internalQuery } from "./_generated/server";
import { authenticatedContext } from "./functions";
import { PLATFORM_SESSION_PROVIDER } from "./platformSession";
import schema from "./schema";
import {
  type MembershipRecheckResult,
  membershipForViktorUserIds,
  VIKTOR_OAUTH_PROVIDER_ID,
} from "./viktorMembership";

declare const process: { env: Record<string, string | undefined> };

const PASSWORD_PROVIDER_ID = "password";

export interface BilledToolAccessOptions {
  /** Let email/password accounts that are not workspace members call it. */
  allowPasswordAccounts?: boolean;
}

export interface AuthAccountRef {
  provider: string;
  providerAccountId: string;
}

export type BilledToolAccess =
  | {
      allowed: true;
      via: "platform_session" | "workspace_member" | "password_opt_in";
    }
  | { allowed: false; reason: string };

/**
 * The caller's seat in an app that keeps one: whether any `members` row bound
 * to them is still active. `null` when the Space has no such table or the
 * caller has no row in it.
 */
export type AppSeat = { active: boolean };

export const APP_SEAT_DEACTIVATED = "app_seat_deactivated";

export const AUTOMATION_SESSION_EXPIRED = "automation_session_expired";

/**
 * Deploy variable the platform sets to `on` per workspace (the backend's
 * `space_automation_session_bound`). On, the platform's automation sign-in
 * (`space_session`) spends the owner's credits only from a session younger
 * than `AUTOMATION_SESSION_MAX_AGE_MS`, only while its Viktor user is still
 * an admitted workspace member, and not once that user's own app seat is
 * switched off. Absent or any other value admits the automation as before.
 */
export const AUTOMATION_SESSION_BOUND_SWITCH =
  "VIKTOR_SPACES_AUTOMATION_SESSION_BOUND";

/** The platform mints the automation's sign-in token for 5 minutes. */
export const AUTOMATION_SESSION_MAX_AGE_MS = 60 * 60 * 1000;

export function automationSessionBoundOn(): boolean {
  return process.env[AUTOMATION_SESSION_BOUND_SWITCH] === "on";
}

/** The automation caller's session as the bound reads it; `null` = switch off. */
export type AutomationSession = { ageMs: number | null };

export function billedToolAccessDecision(
  accounts: AuthAccountRef[],
  membership: MembershipRecheckResult,
  options: BilledToolAccessOptions = {},
  seat: AppSeat | null = null,
  automation: AutomationSession | null = null,
): BilledToolAccess {
  // An app admin switched this person off: the app's own functions refuse
  // them, so its billed tools do too, whatever the workspace says.
  if (seat !== null && !seat.active) {
    return { allowed: false, reason: APP_SEAT_DEACTIVATED };
  }
  if (
    accounts.some(account => account.provider === PLATFORM_SESSION_PROVIDER)
  ) {
    if (automation === null) return { allowed: true, via: "platform_session" };
    if (
      automation.ageMs === null ||
      automation.ageMs > AUTOMATION_SESSION_MAX_AGE_MS
    ) {
      return { allowed: false, reason: AUTOMATION_SESSION_EXPIRED };
    }
    if (membership.status === "allowed") {
      return { allowed: true, via: "platform_session" };
    }
  }
  if (membership.status === "allowed") {
    return { allowed: true, via: "workspace_member" };
  }
  if (
    options.allowPasswordAccounts === true &&
    accounts.some(account => account.provider === PASSWORD_PROVIDER_ID)
  ) {
    return { allowed: true, via: "password_opt_in" };
  }
  if (membership.status === "denied") {
    return { allowed: false, reason: `not_a_member:${membership.reason}` };
  }
  if (membership.status === "indeterminate") {
    return {
      allowed: false,
      reason: `membership_unverified:${membership.reason ?? "unknown"}`,
    };
  }
  return { allowed: false, reason: "not_a_workspace_member" };
}

export function viktorUserIdsFrom(accounts: AuthAccountRef[]): string[] {
  return accounts
    .filter(account => account.provider === VIKTOR_OAUTH_PROVIDER_ID)
    .map(account => account.providerAccountId);
}

const AUTOMATION_ACCOUNT_PREFIX = "viktor:";

/** The Viktor user ids behind the automation sign-in's `viktor:<id>` accounts. */
export function automationViktorUserIdsFrom(
  accounts: AuthAccountRef[],
): string[] {
  return accounts
    .filter(
      account =>
        account.provider === PLATFORM_SESSION_PROVIDER &&
        account.providerAccountId.startsWith(AUTOMATION_ACCOUNT_PREFIX),
    )
    .map(account =>
      account.providerAccountId.slice(AUTOMATION_ACCOUNT_PREFIX.length),
    )
    .filter(id => id.length > 0);
}

export const authAccountsForUser = internalQuery({
  args: { userId: v.id("users") },
  returns: v.array(
    v.object({ provider: v.string(), providerAccountId: v.string() }),
  ),
  handler: async (ctx, { userId }) => {
    const accounts = await ctx.db
      .query("authAccounts")
      .withIndex("userIdAndProvider", q => q.eq("userId", userId))
      .collect();
    return accounts.map(account => ({
      provider: account.provider,
      providerAccountId: account.providerAccountId,
    }));
  },
});

// App templates (Pipeline, the new-app starter, ...) seat people in a `members`
// table with a `userId` and an `active` flag, read through a `by_userId` index;
// an admin deactivates a seat by setting `active: false`. A Space without that
// table and index has no seats, and its rule stays workspace membership alone.
const APP_SEAT_TABLE = "members";
const APP_SEAT_INDEX = "by_userId";

/** One index of a table, as either backend's schema object describes it. */
export type SchemaIndex = { name: string; fields: string[] };

export const UNSUPPORTED_SCHEMA = "viktorToolAccess: unsupported schema shape";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function tableIn(tables: Record<string, unknown>, table: string): unknown {
  return Object.getOwnPropertyDescriptor(tables, table)
    ? tables[table]
    : undefined;
}

function checkedIndexes(
  entries: unknown,
  nameKey: "indexDescriptor" | "name",
): SchemaIndex[] {
  if (!Array.isArray(entries)) throw new Error(UNSUPPORTED_SCHEMA);
  return entries.map(entry => {
    const name = isRecord(entry) ? entry[nameKey] : undefined;
    const fields = isRecord(entry) ? entry.fields : undefined;
    if (
      typeof name !== "string" ||
      !Array.isArray(fields) ||
      !fields.every(field => typeof field === "string")
    ) {
      throw new Error(UNSUPPORTED_SCHEMA);
    }
    return { name, fields: [...fields] };
  });
}

/**
 * A table's indexes, read from the app's schema object on either backend:
 * upstream Convex keeps `tables[t][" indexes"]()`, Livebase keeps the
 * serialised `json.tables[t].indexes`. `null` when the schema has no such
 * table. Any other shape throws, so a gate built on this refuses the call
 * instead of reading the schema as "no seats".
 */
export function schemaIndexes(
  schema: unknown,
  table: string,
): SchemaIndex[] | null {
  if (!isRecord(schema)) throw new Error(UNSUPPORTED_SCHEMA);
  if (isRecord(schema.tables)) {
    const definition = tableIn(schema.tables, table);
    if (definition === undefined) return null;
    const read = isRecord(definition) ? definition[" indexes"] : undefined;
    if (typeof read !== "function") throw new Error(UNSUPPORTED_SCHEMA);
    return checkedIndexes(read.call(definition), "indexDescriptor");
  }
  const json = schema.json;
  if (isRecord(json) && isRecord(json.tables)) {
    const definition = tableIn(json.tables, table);
    if (definition === undefined) return null;
    if (!isRecord(definition)) throw new Error(UNSUPPORTED_SCHEMA);
    return checkedIndexes(definition.indexes, "name");
  }
  throw new Error(UNSUPPORTED_SCHEMA);
}

/**
 * Whether the schema keeps app seats this check can read by user. Takes the
 * whole schema object (`import schema from "./schema"`), on either backend;
 * throws on a shape it cannot read.
 */
export function hasAppSeats(schema: unknown): boolean {
  return (schemaIndexes(schema, APP_SEAT_TABLE) ?? []).some(
    index => index.name === APP_SEAT_INDEX && index.fields[0] === "userId",
  );
}

/** Pure: the seat the rows bound to a user add up to (any active row counts). */
export function appSeatFromRows(rows: { active?: unknown }[]): AppSeat | null {
  if (rows.length === 0) return null;
  return { active: rows.some(row => row.active !== false) };
}

export const appSeatForUser = internalQuery({
  args: { userId: v.id("users") },
  returns: v.union(v.null(), v.object({ active: v.boolean() })),
  handler: async (ctx, { userId }) => {
    if (!hasAppSeats(schema)) return null;
    // The table is the app's, not in this template's schema types.
    const db = ctx.db as unknown as GenericDatabaseReader<GenericDataModel>;
    const rows = await db
      .query(APP_SEAT_TABLE)
      .withIndex(APP_SEAT_INDEX, q => q.eq("userId", userId))
      .take(10);
    return appSeatFromRows(rows as { active?: unknown }[]);
  },
});

/**
 * The seat for the automation sign-in: its own rows, and the rows of the
 * people signed in here as the same Viktor users. A switched-off seat of
 * those people refuses whatever the automation's own rows say.
 */
export const appSeatForAutomationUser = internalQuery({
  args: { userId: v.id("users"), viktorUserIds: v.array(v.string()) },
  returns: v.union(v.null(), v.object({ active: v.boolean() })),
  handler: async (ctx, { userId, viktorUserIds }) => {
    if (!hasAppSeats(schema)) return null;
    const db = ctx.db as unknown as GenericDatabaseReader<GenericDataModel>;
    const own = await db
      .query(APP_SEAT_TABLE)
      .withIndex(APP_SEAT_INDEX, q => q.eq("userId", userId))
      .take(10);
    const linked: { active?: unknown }[] = [];
    for (const viktorUserId of viktorUserIds) {
      const accounts = await ctx.db
        .query("authAccounts")
        .withIndex("providerAndAccountId", q =>
          q
            .eq("provider", VIKTOR_OAUTH_PROVIDER_ID)
            .eq("providerAccountId", viktorUserId),
        )
        .take(10);
      for (const account of accounts) {
        const rows = await db
          .query(APP_SEAT_TABLE)
          .withIndex(APP_SEAT_INDEX, q => q.eq("userId", account.userId))
          .take(10);
        linked.push(...(rows as { active?: unknown }[]));
      }
    }
    const linkedSeat = appSeatFromRows(linked);
    if (linkedSeat !== null && !linkedSeat.active) return linkedSeat;
    return appSeatFromRows(own as { active?: unknown }[]) ?? linkedSeat;
  },
});

/**
 * When the session the automation calls from began: the caller's own session
 * row, or, for a user who is not the caller, that user's newest one. `null`
 * when there is none (an ended session).
 */
export const automationSessionStartedAt = internalQuery({
  args: { userId: v.id("users") },
  returns: v.union(v.null(), v.number()),
  handler: async (ctx, { userId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity !== null) {
      const [subjectUserId, rawSessionId] = identity.subject.split("|");
      if (subjectUserId === userId) {
        const sessionId = rawSessionId
          ? ctx.db.normalizeId("authSessions", rawSessionId)
          : null;
        const session = sessionId === null ? null : await ctx.db.get(sessionId);
        return session === null ? null : session._creationTime;
      }
    }
    const newest = await ctx.db
      .query("authSessions")
      .withIndex("userId", q => q.eq("userId", userId))
      .order("desc")
      .first();
    return newest === null ? null : newest._creationTime;
  },
});

/**
 * Read-only probe for rollouts: runs the real seat-schema read (and, when the
 * app keeps seats, one index read) without a user id. Throws where the seat
 * check would throw.
 */
export const seatSchemaCheck = internalQuery({
  args: {},
  returns: v.object({ seats: v.boolean() }),
  handler: async ctx => {
    const seats = hasAppSeats(schema);
    if (seats) {
      const db = ctx.db as unknown as GenericDatabaseReader<GenericDataModel>;
      await db.query(APP_SEAT_TABLE).withIndex(APP_SEAT_INDEX).take(1);
    }
    return { seats };
  },
});

export const BILLED_TOOL_REFUSED_MESSAGE =
  "This feature uses the Space owner's Viktor credits and is limited " +
  "to members of the owner's workspace. Sign in with Viktor to use it.";

/**
 * A refusal's ConvexError data, which reaches the browser on production
 * deployments (a plain Error's message is redacted there). `unreachable`
 * means the member check could not complete, so the client may retry.
 */
export type BilledToolRefusal = {
  kind: "refused" | "unreachable";
  message: string;
};

export const APP_SEAT_DEACTIVATED_MESSAGE =
  "An admin of this app has switched off your access, so you can't use " +
  "features that spend the Space owner's Viktor credits.";

export function billedToolRefusal(reason: string): BilledToolRefusal {
  if (reason === APP_SEAT_DEACTIVATED) {
    return { kind: "refused", message: APP_SEAT_DEACTIVATED_MESSAGE };
  }
  return {
    kind: reason.startsWith("membership_unverified:")
      ? "unreachable"
      : "refused",
    message: BILLED_TOOL_REFUSED_MESSAGE,
  };
}

/**
 * The same decision for a user who is not the caller: an internal action that
 * bills on behalf of the user whose mutation scheduled it.
 */
export async function billedToolAccessForUser(
  ctx: Pick<ActionCtx, "runQuery">,
  userId: Id<"users">,
  options: BilledToolAccessOptions = {},
): Promise<BilledToolAccess> {
  const accounts: AuthAccountRef[] = await ctx.runQuery(
    internal.viktorToolAccess.authAccountsForUser,
    { userId },
  );
  const bound =
    automationSessionBoundOn() &&
    accounts.some(account => account.provider === PLATFORM_SESSION_PROVIDER);
  const automationIds = bound ? automationViktorUserIdsFrom(accounts) : [];
  const seat: AppSeat | null = bound
    ? await ctx.runQuery(internal.viktorToolAccess.appSeatForAutomationUser, {
        userId,
        viktorUserIds: automationIds,
      })
    : await ctx.runQuery(internal.viktorToolAccess.appSeatForUser, {
        userId,
      });
  if (seat !== null && !seat.active) {
    // Refused whatever the workspace says; skip the member check's round trip.
    return billedToolAccessDecision(
      accounts,
      { status: "not_applicable" },
      options,
      seat,
    );
  }
  let automation: AutomationSession | null = null;
  if (bound) {
    const startedAt: number | null = await ctx.runQuery(
      internal.viktorToolAccess.automationSessionStartedAt,
      { userId },
    );
    automation = { ageMs: startedAt === null ? null : Date.now() - startedAt };
    if (
      automation.ageMs === null ||
      automation.ageMs > AUTOMATION_SESSION_MAX_AGE_MS
    ) {
      return billedToolAccessDecision(
        accounts,
        { status: "not_applicable" },
        options,
        seat,
        automation,
      );
    }
  }
  const membership = await membershipForViktorUserIds([
    ...new Set([...viktorUserIdsFrom(accounts), ...automationIds]),
  ]);
  return billedToolAccessDecision(
    accounts,
    membership,
    options,
    seat,
    automation,
  );
}

export function makeBilledToolAction(options: BilledToolAccessOptions = {}) {
  return customAction(
    action,
    customCtx(async ctx => {
      const { userId } = await authenticatedContext(ctx);
      const access = await billedToolAccessForUser(ctx, userId, options);
      if (!access.allowed) {
        console.warn(`Viktor tool call refused: ${access.reason}`);
        throw new ConvexError(billedToolRefusal(access.reason));
      }
      return { userId };
    }),
  );
}

/** For wrappers around billed Viktor tools; see the file header. */
export const billedToolAction = makeBilledToolAction();

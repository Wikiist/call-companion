import { v } from "convex/values";
import demoClient from "../src/cc/assets/demo-client.json";
import useCases from "../src/cc/assets/use-cases.json";
import { authenticatedMutation, authenticatedQuery } from "./functions";
import { clientFields } from "./schema";

const tables = [
  "clients",
  "intakeAnswers",
  "callSessions",
  "transcriptLines",
  "suggestions",
  "people",
] as const;
export const load = authenticatedQuery({
  args: {},
  handler: async ctx => {
    const state = await ctx.db
      .query("userState")
      .withIndex("by_user", q => q.eq("userId", ctx.userId))
      .unique();
    const clients = await ctx.db
      .query("clients")
      .withIndex("by_user", q => q.eq("userId", ctx.userId))
      .collect();
    const suggestions = await ctx.db
      .query("suggestions")
      .withIndex("by_user", q => q.eq("userId", ctx.userId))
      .collect();
    const answers = await ctx.db.query("intakeAnswers").withIndex("by_user", q => q.eq("userId", ctx.userId)).collect();
    return { seeded: state?.seeded ?? false, clients, suggestions, answers };
  },
});

export const answerIntake = authenticatedMutation({
  args: { id: v.string(), clientId: v.string(), questionId: v.string(), answer: v.string(), skipped: v.boolean(), createdAt: v.string() },
  returns: v.null(),
  handler: async (ctx, answer) => {
    const client = await ctx.db.query("clients").withIndex("by_user_id", q => q.eq("userId", ctx.userId).eq("id", answer.clientId)).unique();
    if (!client) throw new Error("Client not found");
    const rows = await ctx.db.query("intakeAnswers").withIndex("by_user", q => q.eq("userId", ctx.userId)).collect();
    if (!rows.some(r => r.id === answer.id)) await ctx.db.insert("intakeAnswers", { ...answer, userId: ctx.userId });
    return null;
  },
});
export const seed = authenticatedMutation({
  args: { reset: v.optional(v.boolean()) },
  handler: async (ctx, { reset }) => {
    const state = await ctx.db
      .query("userState")
      .withIndex("by_user", q => q.eq("userId", ctx.userId))
      .unique();
    if (state?.seeded && !reset) return;
    if (reset)
      for (const table of tables) {
        const rows = await ctx.db
          .query(table)
          .withIndex("by_user", q => q.eq("userId", ctx.userId))
          .collect();
        for (const row of rows) await ctx.db.delete(row._id);
      }
    const now = new Date().toISOString();
    await ctx.db.insert("clients", {
      ...demoClient,
      createdAt: now,
      updatedAt: now,
      userId: ctx.userId,
    });
    if (state) await ctx.db.patch(state._id, { seeded: true });
    else await ctx.db.insert("userState", { userId: ctx.userId, seeded: true });
  },
});
export const saveClient = authenticatedMutation({
  args: { client: v.object(clientFields) },
  handler: async (ctx, { client }) => {
    const existing = await ctx.db
      .query("clients")
      .withIndex("by_user_id", q =>
        q.eq("userId", ctx.userId).eq("id", client.id),
      )
      .unique();
    if (existing) await ctx.db.patch(existing._id, client);
    else await ctx.db.insert("clients", { ...client, userId: ctx.userId });
  },
});
export const deleteClient = authenticatedMutation({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const client = await ctx.db
      .query("clients")
      .withIndex("by_user_id", q => q.eq("userId", ctx.userId).eq("id", id))
      .unique();
    if (!client) return;
    const sessions = await ctx.db
      .query("callSessions")
      .withIndex("by_user", q => q.eq("userId", ctx.userId))
      .collect();
    const sessionIds = new Set(
      sessions.filter(s => s.clientId === id).map(s => s.id),
    );
    for (const table of tables) {
      const rows = await ctx.db
        .query(table)
        .withIndex("by_user", q => q.eq("userId", ctx.userId))
        .collect();
      for (const row of rows)
        if (
          ("clientId" in row && row.clientId === id) ||
          (table === "clients" && row.id === id) ||
          ("sessionId" in row && sessionIds.has(row.sessionId ?? ""))
        )
          await ctx.db.delete(row._id);
    }
  },
});

export const pinFromLibrary = authenticatedMutation({
  args: { clientId: v.string(), useCaseId: v.string(), id: v.string() },
  handler: async (ctx, { clientId, useCaseId, id }) => {
    const client = await ctx.db
      .query("clients")
      .withIndex("by_user_id", q =>
        q.eq("userId", ctx.userId).eq("id", clientId),
      )
      .unique();
    if (!client) throw new Error("Client not found");
    if (!useCases.some(c => c.id === useCaseId))
      throw new Error("Use case not found");
    const rows = await ctx.db
      .query("suggestions")
      .withIndex("by_user", q => q.eq("userId", ctx.userId))
      .collect();
    if (
      rows.some(
        s =>
          s.clientId === clientId &&
          s.useCaseId === useCaseId &&
          ["pinned", "proposed", "agreed", "started"].includes(s.status),
      )
    )
      return;
    await ctx.db.insert("suggestions", {
      userId: ctx.userId,
      id,
      clientId,
      useCaseId,
      sessionId: null,
      score: 0,
      status: "pinned",
      pinnedAt: new Date().toISOString(),
      firstSeenAt: null,
      evidence: [],
      ownerPersonId: null,
      boardOrder: null,
      draftEdits: {},
    });
  },
});

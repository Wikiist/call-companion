import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
export const clientFields = {
  id: v.string(),
  isDemo: v.boolean(),
  name: v.string(),
  headcount: v.union(v.number(), v.null()),
  industry: v.string(),
  website: v.string(),
  country: v.string(),
  tools: v.array(v.string()),
  teams: v.array(v.string()),
  pains: v.array(v.string()),
  notes: v.string(),
  stageId: v.union(v.number(), v.null()),
  stageConfirmed: v.boolean(),
  createdAt: v.string(),
  updatedAt: v.string(),
};
const base = { userId: v.id("users"), id: v.string(), clientId: v.string() };
const nullableString = v.union(v.string(), v.null());
export const callSessionsFields = {
    ...base,
    source: v.union(v.literal("replay"), v.literal("mic")),
    demoCallId: nullableString,
    state: v.union(
      v.literal("running"),
      v.literal("paused"),
      v.literal("stopped"),
    ),
    callTimeSec: v.number(),
    nextLineIndex: v.number(),
    speed: v.union(v.literal(1), v.literal(2), v.literal(4)),
    stageHint: v.union(
      v.null(),
      v.object({
        stageId: v.number(),
        lineId: v.string(),
        quote: v.string(),
        resolved: v.boolean(),
      }),
    ),
    startedAt: v.string(),
    updatedAt: v.string(),
  };

export const transcriptLinesFields = {
    userId: v.id("users"),
    id: v.string(),
    sessionId: v.string(),
    speakerId: nullableString,
    speakerLabel: v.string(),
    t: v.number(),
    text: v.string(),
    matches: v.array(
      v.object({
        start: v.number(),
        end: v.number(),
        kind: v.union(
          v.literal("trigger"),
          v.literal("tool"),
          v.literal("pain"),
          v.literal("team"),
        ),
        ref: v.string(),
      }),
    ),
  };

export const suggestionsFields = {
    ...base,
    sessionId: nullableString,
    useCaseId: v.string(),
    score: v.number(),
    status: v.union(
      v.literal("new"),
      v.literal("pinned"),
      v.literal("dismissed"),
      v.literal("proposed"),
      v.literal("agreed"),
      v.literal("started"),
    ),
    pinnedAt: nullableString,
    firstSeenAt: v.union(v.number(), v.null()),
    evidence: v.array(
      v.object({ lineId: v.string(), quote: v.string(), ref: v.string() }),
    ),
    ownerPersonId: nullableString,
    boardOrder: v.union(v.number(), v.null()),
    draftEdits: v.object({
      viktorPrompt: v.optional(v.string()),
      skillOutline: v.optional(v.string()),
      slackIntro: v.optional(v.string()),
    }),
  };

export const peopleFields = {
    ...base,
    name: v.string(),
    role: v.string(),
    team: v.string(),
    spoke: v.boolean(),
    stance: v.union(
      v.literal("champion"),
      v.literal("neutral"),
      v.literal("sceptic"),
      v.literal("unknown"),
    ),
    stanceSource: v.union(v.literal("engine"), v.literal("consultant")),
    gains: v.string(),
    concerns: v.string(),
    nextMove: v.string(),
    mentions: v.array(
      v.object({ lineId: v.string(), quote: v.string(), t: v.number() }),
    ),
    reportsTo: nullableString,
    // Fields the consultant edited (gains, concerns, nextMove), so an edit,
    // even to empty, survives the next call.
    editedFields: v.optional(v.array(v.string())),
  };

export default defineSchema({
  ...authTables,
  userState: defineTable({ userId: v.id("users"), seeded: v.boolean() }).index(
    "by_user",
    ["userId"],
  ),
  clients: defineTable({ userId: v.id("users"), ...clientFields })
    .index("by_user", ["userId"])
    .index("by_user_id", ["userId", "id"]),
  intakeAnswers: defineTable({
    ...base,
    questionId: v.string(),
    answer: v.string(),
    skipped: v.boolean(),
    createdAt: v.string(),
  }).index("by_user", ["userId"]),
  callSessions: defineTable(callSessionsFields).index("by_user", ["userId"]),
  transcriptLines: defineTable(transcriptLinesFields).index("by_user", ["userId"]),
  suggestions: defineTable(suggestionsFields).index("by_user", ["userId"]),
  people: defineTable(peopleFields).index("by_user", ["userId"]),
});

import demoCall from "./assets/demo-call.json";
import demoClient from "./assets/demo-client.json";
import questions from "./assets/intake-questions.json";
import stages from "./assets/stages.json";
import seedUseCases from "./assets/use-cases.json";
import seedVocab from "./assets/vocab.json";
import integrations from "./catalog/integrations.json";
import stageSignalData from "./catalog/stage-signals.json";
import extras from "./catalog/use-case-extras.json";
import moreUseCases from "./catalog/use-cases-more.json";
import moreVocab from "./catalog/vocab-more.json";

const useCaseExtras: Record<
  string,
  { triggers?: string[]; keywords?: string[] }
> = extras;

/**
 * The seed (src/cc/assets, verbatim from the spec) plus the catalog (src/cc/catalog): every app
 * in Viktor's public integration directory, more use cases and stage signals. Seed records are
 * never changed; catalog records are added after them.
 */
type ToolTerm = {
  id: string;
  label: string;
  phrases: string[];
  category?: string;
};
const seedCategories: Record<string, string> = integrations.seedCategories;
const toolPhrases: Record<string, string[]> = moreVocab.toolPhrases;
const tools: ToolTerm[] = [
  ...seedVocab.tools.map(t => ({
    ...t,
    // Spellings speech captions produce, such as "click up".
    phrases: [...t.phrases, ...(toolPhrases[t.id] ?? [])],
    category: seedCategories[t.id],
  })),
  ...integrations.tools.map(({ id, label, phrases, category }) => ({
    id,
    label,
    phrases,
    category,
  })),
];
const teamPhrases: Record<string, string[]> = moreVocab.teamPhrases;
const painPhrases: Record<string, string[]> = moreVocab.painPhrases;
/** Pains grouped into bigger themes, to see patterns across clients and calls. */
export const painGroups: Record<string, string[]> = moreVocab.painGroups;
export const painGroupOf = (painId: string) =>
  Object.entries(painGroups).find(([, ids]) => ids.includes(painId))?.[0] ??
  "Other";
const vocab = {
  teams: seedVocab.teams.map(t => ({
    ...t,
    phrases: [...t.phrases, ...(teamPhrases[t.id] ?? [])],
  })),
  tools,
  pains: [
    ...seedVocab.pains.map(t => ({
      ...t,
      phrases: [...t.phrases, ...(painPhrases[t.id] ?? [])],
    })),
    ...moreVocab.pains,
  ],
};
const useCases = [
  // Seed use cases work with any app of their tools' categories (Slack, used by all, is left out).
  ...seedUseCases.map(u => ({
    ...u,
    // Words clients use for these jobs that the seed triggers miss (from live test calls).
    triggers: [...u.triggers, ...(useCaseExtras[u.id]?.triggers ?? [])],
    keywords: [...(useCaseExtras[u.id]?.keywords ?? [])],
    categories: [
      ...new Set(
        u.tools.map(id => seedCategories[id]).filter(c => c && c !== "chat"),
      ),
    ],
  })),
  ...moreUseCases,
];
/** Tools worth a menu entry: the seed's plus every tool a use case names. */
const usedTools = new Set(useCases.flatMap(u => u.tools));
export const menuTools = tools.filter(
  t => seedVocab.tools.some(s => s.id === t.id) || usedTools.has(t.id),
);
export const stageSignals = stageSignalData.signals;
export const integrationClaim = {
  text: integrations.claim,
  url: integrations.claimUrl,
  listed: integrations.tools.length + seedVocab.tools.length,
};

const CATEGORY_LABELS: Record<string, string> = {
  "project-management": "project-management",
  docs: "docs and wiki",
  files: "file storage",
  spreadsheets: "spreadsheet",
  meetings: "meeting and call recording",
  calendar: "calendar and booking",
  email: "email",
  chat: "chat",
  "phone-sms": "phone and SMS",
  "time-tracking": "time-tracking",
  "e-signature": "e-signature",
  legal: "legal",
  outbound: "outbound and enrichment",
  ads: "ads",
  social: "social media",
  "seo-web": "SEO and website",
  bi: "BI and dashboard",
  payments: "payments and billing",
  spend: "spend and expense",
  accounting: "accounting",
  hr: "HR",
  recruiting: "recruiting",
  support: "help desk",
  logistics: "shipping and inventory",
  "field-ops": "field operations",
  engineering: "engineering",
  data: "database",
  design: "design and media",
  crm: "CRM",
  marketing: "email marketing",
  analytics: "product analytics",
  ecommerce: "e-commerce",
  ai: "AI",
};
/** How many apps of a category Viktor's public directory lists, for "and N more" lines. */
export function categoryApps(category: string) {
  return {
    label: CATEGORY_LABELS[category] ?? category,
    count: tools.filter(t => t.category === category).length,
  };
}
/** How Viktor would run a use case, read from its description: schedule, trigger, Space, approval. */
export function howItRuns(u: {
  summary: string;
  drafts: { viktorPrompt: string };
}) {
  const text = `${u.summary} ${u.drafts.viktorPrompt}`.toLowerCase();
  const out: string[] = [];
  if (
    /\bevery (weekday|morning|monday|day|week|month|2 hours|hour)|\bdaily\b|\bweekly\b|twice a day|on mondays/.test(
      text,
    )
  )
    out.push("Runs on a schedule (a routine)");
  if (
    /\bwhen (a|someone|an|the|each)\b|\bafter (every|each)\b|\bbefore each\b/.test(
      text,
    )
  )
    out.push("Starts when something happens (a trigger)");
  if (/\bspace\b|dashboard|live (page|board|version|results)/.test(text))
    out.push("Keeps a live page (a Space)");
  if (/approv|asks before|nothing (changes|goes out)/.test(text))
    out.push("Asks a person before anything goes out");
  out.push("Learns your way of working as a skill");
  return out;
}

/** One colour per stage, from peach (just starting) to deep blue (next big bet), on the Viktor palette. */
export const STAGE_COLORS: Record<number, { bg: string; ink: string }> = {
  1: { bg: "#FFE3D3", ink: "#7A3F22" },
  2: { bg: "#FFC9AC", ink: "#6B3518" },
  3: { bg: "#FFAE8A", ink: "#5C2A10" },
  4: { bg: "#F7B8D2", ink: "#6E2147" },
  5: { bg: "#E6BDF2", ink: "#55206E" },
  6: { bg: "#D2C6FF", ink: "#33238A" },
  7: { bg: "#A796FF", ink: "#1D1260" },
  8: { bg: "#4F63E8", ink: "#FFFFFF" },
  9: { bg: "#2B2A9E", ink: "#FFFFFF" },
  10: { bg: "#150079", ink: "#FFFFFF" },
};
export const STAGE_PHASES = [
  {
    name: "Founder-led",
    ids: [1, 2, 3],
    about: "The founder sells and delivers. No team yet, or only freelancers.",
  },
  {
    name: "Small team",
    ids: [4, 5, 6],
    about: "The first hires. Focus and more value per customer decide growth.",
  },
  {
    name: "Scaling",
    ids: [7, 8, 9, 10],
    about:
      "Teams, managers and systems. Efficiency and handoffs decide growth.",
  },
];

export { stages, vocab, useCases, questions, demoClient, demoCall };
export type Client = Omit<typeof demoClient, "headcount" | "stageId"> & {
  headcount: number | null;
  stageId: number | null;
  createdAt: string;
  updatedAt: string;
};
export function createDemoClient(): Client {
  const now = new Date().toISOString();
  return { ...demoClient, createdAt: now, updatedAt: now };
}
export function validateSeeds(
  data = { stages, vocab, useCases, questions, demoClient, demoCall },
): string[] {
  const errors: string[] = [];
  const unique = (name: string, records: { id: string | number }[]) => {
    const ids = records.map(r => r.id);
    if (new Set(ids).size !== ids.length) errors.push(`${name}: duplicate ids`);
  };
  unique("Stages", data.stages);
  unique("Use cases", data.useCases);
  unique("Questions", data.questions.questions);
  unique("Speakers", data.demoCall.speakers);
  unique("Lines", data.demoCall.lines);
  for (const group of ["teams", "tools", "pains"] as const) {
    unique(group, data.vocab[group]);
    const ids = new Set(data.vocab[group].map(t => t.id));
    for (const item of data.useCases)
      for (const id of item[group]) {
        if (!ids.has(id)) errors.push(`${item.id}: unknown ${group} ${id}`);
      }
  }
  for (const item of data.useCases) {
    if (item.proof.type !== "consultant-idea" && !item.proof.url)
      errors.push(`${item.id}: source URL missing`);
  }
  const speakers = new Set(data.demoCall.speakers.map(s => s.id));
  data.demoCall.lines.forEach((line, i) => {
    if (!speakers.has(line.speakerId))
      errors.push(`${line.id}: unknown speaker`);
    if (i > 0 && line.t <= data.demoCall.lines[i - 1].t)
      errors.push(`${line.id}: time must increase`);
  });
  return errors;
}
export const seedProblems = validateSeeds();

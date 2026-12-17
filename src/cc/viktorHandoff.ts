/**
 * Hand-off to Viktor: when a use case is Started, Viktor should open a new chat in the client's
 * workspace and begin, with everything this app gathered. Until that connection exists, the brief
 * is copied so the consultant can paste it into a Viktor chat.
 *
 * To connect: replace `send` with a call to Viktor (a chat or Job created through Viktor's API or
 * an MCP tool) on the consultant's own Viktor account for demos, or the client's workspace later.
 * Keep the message within what the account's credits allow: ask Viktor for a first version only.
 */
export type ViktorBrief = {
  client: string;
  useCase: string;
  summary: string;
  quote: string | null;
  owner: string | null;
  tools: string[];
  firstStep: string;
  prompt: string;
  skill: string;
  slackIntro: string;
  proofUrl: string | null;
};

export const viktorConnection = {
  connected: false,
  /** Set when Viktor is connected, e.g. the consultant's workspace name. */
  workspace: null as string | null,
};

export function briefText(b: ViktorBrief): string {
  return [
    `New job from a discovery call with ${b.client}: ${b.useCase}`,
    "",
    `What to build: ${b.summary}`,
    b.quote ? `In the client's words: "${b.quote}"` : "",
    b.owner ? `Owner at ${b.client}: ${b.owner}` : "",
    b.tools.length ? `Their tools: ${b.tools.join(", ")}` : "",
    `First step: ${b.firstStep}`,
    "",
    "Prompt:",
    b.prompt,
    "",
    "Save this as a skill:",
    b.skill,
    "",
    "Message for the team when it runs:",
    b.slackIntro,
    "",
    "Start with a first working version only, and ask before anything is sent outside the company.",
    b.proofUrl ? `Reference: ${b.proofUrl}` : "",
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n");
}

/** Sends the brief to Viktor when connected; otherwise copies it. */
export async function send(
  b: ViktorBrief,
): Promise<"sent" | "copied" | "failed"> {
  const text = briefText(b);
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}

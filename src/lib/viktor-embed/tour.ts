/**
 * Walkthroughs over the embed bridge (`bridge.ts`): the `tour` envelopes a
 * Space and the Viktor app framing it exchange.
 *
 * Frame → shell:  `tour` with the walkthroughs (stories) the Space's tour
 *                 module has, their state and the one playing now;
 *                 `tour-feedback` when the reader gives a walkthrough step
 *                 a thumbs-up.
 * Shell → frame:  `tour` with `play` or `stop`, for one story or none named
 *                 (`play` may carry `feedback`, see below).
 *
 * The bridge only relays. The `space-tour` module, when a Space has it,
 * raises `TOUR_STATE_EVENT` on the window with its stories, and the bridge
 * forwards them as a `tour` message (cleaned by `tourStateMessage`); the
 * bridge raises `TOUR_REQUEST_EVENT` once it can talk to the shell, so a
 * module that announced before is asked again. A shell `tour` command is
 * raised as `TOUR_COMMAND_EVENT` for the module to act on. A Space without
 * the module never sends `tour`, and the shell's commands reach nobody.
 *
 * Feedback on a walkthrough: a `play` with `feedback` ("viewer" or "owner")
 * asks the module to offer Not right? and a thumbs-up on each step (Edit
 * step for an owner). The module raises `TOUR_FEEDBACK_EVENT` with the step
 * (`TourFeedback`). A thumbs-up travels as `tour-feedback`; Not right? and
 * Edit step open the annotation layer's comment box on the highlighted
 * element, its target tagged with the step (`walkthrough`), so the shell
 * gets a normal `selection` and opens its usual draft there.
 *
 * Kept apart from `bridge.ts` on purpose: the template upgrade skips a
 * managed file its Space changed, so the written files may meet an older
 * `bridge.ts`. This file needs only the envelope constants every
 * `bridge.ts` has had.
 */
import {
  EMBED_BRIDGE_VERSION,
  EMBED_MESSAGE_SOURCE,
  SHELL_MESSAGE_SOURCE,
} from "./bridge";

/** Window event the tour module raises with its stories (`detail`: `TourAnnouncement`). */
export const TOUR_STATE_EVENT = "viktor-embed-tour-state";
/** Window event the bridge raises when it wants the tour module to announce again. */
export const TOUR_REQUEST_EVENT = "viktor-embed-tour-request";
/** Window event the bridge raises with a shell command (`detail`: `TourCommand`). */
export const TOUR_COMMAND_EVENT = "viktor-embed-tour-command";

export type TourStoryStatus = "draft" | "published";
/** `none`: no walkthrough; `draft`: only drafts; `published`: at least one viewers get. */
export type TourOverallState = "none" | TourStoryStatus;
export type TourStory = {
  id: string;
  title: string;
  status: TourStoryStatus;
  steps: number;
};
export type TourAnnouncement = {
  state: TourOverallState;
  stories: TourStory[];
  /** The story playing now, or null. */
  playing: string | null;
};
export type TourFeedbackMode = "viewer" | "owner";
export type TourCommand = {
  command: "play" | "stop";
  story?: string;
  feedback?: TourFeedbackMode;
};

/** Window event the tour module raises when the reader reacts to a step (`detail`: `TourFeedback`). */
export const TOUR_FEEDBACK_EVENT = "viktor-embed-tour-feedback";
/** The step a reaction is about, as it is stored with a discussion's target. */
export type WalkthroughTag = {
  story: string;
  story_title: string;
  step_id: string;
  step: number;
  steps: number;
};
export type TourFeedback = {
  reaction: "like" | "not-right" | "edit";
  walkthrough: WalkthroughTag;
  /** The element the step highlights, when it has one on screen. */
  element: Element | null;
};

/** Frame → shell. */
export type TourStateMessage = {
  source: typeof EMBED_MESSAGE_SOURCE;
  version: typeof EMBED_BRIDGE_VERSION;
  type: "tour";
} & TourAnnouncement;

/** Frame → shell: a thumbs-up on a walkthrough step. */
export type TourFeedbackMessage = {
  source: typeof EMBED_MESSAGE_SOURCE;
  version: typeof EMBED_BRIDGE_VERSION;
  type: "tour-feedback";
  reaction: "like";
  walkthrough: WalkthroughTag;
};

const TOUR_STORY_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_TOUR_STORIES = 20;
const MAX_TOUR_TITLE = 120;

/** A shell `tour` command, or null when it is not one. */
export function tourCommand(value: unknown): TourCommand | null {
  if (typeof value !== "object" || value === null) return null;
  const { command, story, feedback } = value as Record<string, unknown>;
  if (command !== "play" && command !== "stop") return null;
  if (
    story !== undefined &&
    (typeof story !== "string" || !TOUR_STORY_ID.test(story))
  )
    return null;
  if (feedback !== undefined && feedback !== "viewer" && feedback !== "owner")
    return null;
  return {
    command,
    ...(story === undefined ? {} : { story }),
    ...(feedback === undefined || command !== "play" ? {} : { feedback }),
  };
}

const MAX_TOUR_STEPS = 500;

/** The step tag from what the module raised, or null when it is malformed. */
export function walkthroughTag(value: unknown): WalkthroughTag | null {
  if (typeof value !== "object" || value === null) return null;
  const { story, story_title, step_id, step, steps } = value as Record<
    string,
    unknown
  >;
  if (typeof story !== "string" || !TOUR_STORY_ID.test(story)) return null;
  if (typeof step_id !== "string" || !TOUR_STORY_ID.test(step_id)) return null;
  const count = (n: unknown) =>
    typeof n === "number" &&
    Number.isInteger(n) &&
    n >= 1 &&
    n <= MAX_TOUR_STEPS;
  if (!count(step) || !count(steps) || (step as number) > (steps as number))
    return null;
  return {
    story,
    story_title:
      typeof story_title === "string"
        ? story_title.trim().slice(0, MAX_TOUR_TITLE)
        : "",
    step_id,
    step: step as number,
    steps: steps as number,
  };
}

/** What the module raised on a step, or null when it is malformed. */
export function tourFeedback(detail: unknown): TourFeedback | null {
  if (typeof detail !== "object" || detail === null) return null;
  const raw = detail as Record<string, unknown>;
  if (
    raw.reaction !== "like" &&
    raw.reaction !== "not-right" &&
    raw.reaction !== "edit"
  )
    return null;
  const walkthrough = walkthroughTag(raw.walkthrough);
  if (walkthrough === null) return null;
  const element =
    typeof Element !== "undefined" && raw.element instanceof Element
      ? raw.element
      : null;
  return { reaction: raw.reaction, walkthrough, element };
}

export function tourFeedbackMessage(
  walkthrough: WalkthroughTag,
): TourFeedbackMessage {
  return {
    source: EMBED_MESSAGE_SOURCE,
    version: EMBED_BRIDGE_VERSION,
    type: "tour-feedback",
    reaction: "like",
    walkthrough,
  };
}

/** The command a shell envelope carries, or null when it is not a `tour` one. */
export function tourShellCommand(data: unknown): TourCommand | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as Record<string, unknown>;
  if (
    message.source !== SHELL_MESSAGE_SOURCE ||
    message.version !== EMBED_BRIDGE_VERSION ||
    message.type !== "tour"
  )
    return null;
  return tourCommand(message);
}

/**
 * The `tour` message for what the module announced, or null when the
 * announcement is malformed. Only the known fields travel: ids that fit the
 * pattern, titles trimmed and cut short, at most 20 stories.
 */
export function tourStateMessage(detail: unknown): TourStateMessage | null {
  if (typeof detail !== "object" || detail === null) return null;
  const raw = detail as Record<string, unknown>;
  if (!Array.isArray(raw.stories)) return null;
  const stories: TourStory[] = [];
  for (const value of raw.stories.slice(0, MAX_TOUR_STORIES)) {
    if (typeof value !== "object" || value === null) return null;
    const { id, title, status, steps } = value as Record<string, unknown>;
    if (typeof id !== "string" || !TOUR_STORY_ID.test(id)) return null;
    if (typeof title !== "string") return null;
    if (status !== "draft" && status !== "published") return null;
    if (typeof steps !== "number" || !Number.isInteger(steps) || steps < 0)
      return null;
    stories.push({
      id,
      title: title.trim().slice(0, MAX_TOUR_TITLE),
      status,
      steps,
    });
  }
  const playing =
    typeof raw.playing === "string" &&
    stories.some(story => story.id === raw.playing)
      ? raw.playing
      : null;
  return {
    source: EMBED_MESSAGE_SOURCE,
    version: EMBED_BRIDGE_VERSION,
    type: "tour",
    state: tourOverallState(stories),
    stories,
    playing,
  };
}

/** `published` when any story is, else `draft` when there are stories, else `none`. */
export function tourOverallState(
  stories: readonly Pick<TourStory, "status">[],
): TourOverallState {
  if (stories.some(story => story.status === "published")) return "published";
  return stories.length > 0 ? "draft" : "none";
}

/** Posts a `tour` or `tour-feedback` message to the shell at `origin`. */
export function postTourToShell(
  origin: string,
  message: TourStateMessage | TourFeedbackMessage,
): void {
  window.parent.postMessage(message, origin);
}

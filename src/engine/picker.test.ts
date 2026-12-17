// @ts-ignore Bun provides the native test module; no production dependency is required.
import { describe, expect, test } from "bun:test";
import {
  demoCall,
  demoClient,
  stageSignals,
  stages,
  useCases,
  vocab,
} from "../cc/seed";
import { createEngine, keywords, stem } from "./engine";
import type { EngineInput, LineIn } from "./types";

/** The app's real input: the seed plus the integration catalog, extra use cases and stage signals. */
const input = {
  client: demoClient,
  vocab,
  useCases,
  stages,
  stageSignals,
  speakers: demoCall.speakers,
} as unknown as EngineInput;
const mic = (text: string, id: string, t = 0): LineIn => ({
  id,
  text,
  speakerId: null,
  speakerLabel: "Speaker",
  isConsultant: false,
  t,
});
function talk(lines: string[], client: Partial<EngineInput["client"]> = {}) {
  const engine = createEngine({
    ...input,
    client: { ...input.client, ...client },
  });
  for (const [i, text] of lines.entries())
    engine.addLine(mic(text, `m${i}`, i * 10));
  return engine;
}

describe("Suggestion picker: follows what is said", () => {
  test("stems join word forms and drop filler", () => {
    expect(["briefings", "briefing", "brief"].map(stem)).toEqual([
      "brief",
      "brief",
      "brief",
    ]);
    expect(stem("organising")).toBe(stem("organized"));
    expect(
      keywords("So, I'm trying to organise our ClickUp workspace"),
    ).toEqual(["organiz", "clickup", stem("workspace")]);
  });

  test("a ClickUp and daily-briefing conversation ranks the morning briefing first", () => {
    const engine = talk([
      "So what I'm trying to do is organize our ClickUp workspace, it's all over the place.",
      "And I'd love daily briefings for the team so they can jump straight into the action.",
    ]);
    const ids = engine.ranking().map(r => r.useCaseId);
    expect(ids[0]).toBe("daily-team-briefing");
    expect(ids).toContain("pm-workspace-cleanup");
    expect(ids.some(id => /xero|invoice|bookkeeping|retainer/.test(id))).toBe(
      false,
    );
    expect(engine.toolsHeard()).toEqual(["clickup"]);
  });

  test("browser captions spelling 'click up' still counts as ClickUp", () => {
    expect(
      talk(["We moved everything to click up last year."]).toolsHeard(),
    ).toEqual(["clickup"]);
  });

  test("any app in Viktor's directory is heard, and its category reaches matching use cases", () => {
    const engine = talk([
      "Our reps live in Pipedrive and demo requests sit there for a day before anyone replies.",
    ]);
    expect(engine.toolsHeard()).toContain("pipedrive");
    const lead = engine.ranking().find(r => r.useCaseId === "speed-to-lead");
    expect(lead?.hits).toBeGreaterThan(0);
    expect(engine.ranking()[0].useCaseId).toBe("speed-to-lead");
  });

  test("a tool on its own reveals nothing; it only adds weight to a job that was described", () => {
    expect(talk(["We use Asana."]).ranking()).toEqual([]);
  });

  test("the consultant's question is context for the answer but never evidence", () => {
    const engine = createEngine(input);
    engine.addLine({
      ...mic("Do your teams get a daily briefing?", "q"),
      isConsultant: true,
    });
    expect(engine.ranking()).toEqual([]);
  });

  test("recent evidence lifts a card: the panel follows the current topic", () => {
    const engine = talk([
      "Every Monday we build the weekly sales report by hand.",
      "Also, I spend hours chasing people for status updates in Asana.",
    ]);
    expect(
      engine
        .ranking()
        .slice(0, 2)
        .map(r => r.useCaseId),
    ).toContain("deliverables-on-time");
  });
});

describe("Company stage from more than headcount", () => {
  test("two signals for the same stage give a stage hint without any headcount", () => {
    const engine = talk(["Right now it's just me and two freelancers."], {
      stageId: null,
    });
    expect(engine.stageHint()).toMatchObject({
      stageId: 3,
      basis: "signals",
      headcount: null,
      kind: "switch",
    });
    expect("Right now it's just me and two freelancers.").toContain(
      engine.stageHint()!.matchedWords,
    );
  });

  test("one signal is not enough, and a later headcount replaces a signal hint", () => {
    const engine = talk(["We got our first paying customers last month."], {
      stageId: null,
    });
    expect(engine.stageHint()).toBeNull();
    engine.addLine(mic("It's just me and a few freelancers.", "f"));
    expect(engine.stageHint()?.basis).toBe("signals");
    engine.addLine(mic("Well, about 12 people if you count part-timers.", "h"));
    expect(engine.stageHint()).toMatchObject({
      stageId: 6,
      basis: "headcount",
      headcount: 12,
    });
  });
});

describe("A new company on the mic: the profile and people fill in live", () => {
  const call = [
    "Hi, thanks for having me. I'm Ola, the founder of Brightline Studio.",
    "Honestly our ClickUp workspace is all over the place, nobody knows who owns what.",
    "Our project manager, Kuba, spends hours chasing people for status updates.",
    "And new leads from the website form wait two days before anyone replies.",
  ];

  test("people come from introductions, with role, team and decision maker", () => {
    const people = talk(call, { stageId: null, tools: [], pains: [] }).people();
    expect(people.map(p => [p.name, p.role, p.team, p.decisionMaker])).toEqual([
      ["Ola", "founder", "leadership", true],
      ["Kuba", "project manager", "operations", false],
    ]);
    expect(people[0].spoke).toBe(true);
  });

  test("heard() lists tools, teams and pains in order; ordinary words are not apps", () => {
    const heard = talk(call).heard();
    expect(heard.tools).toEqual(["clickup"]);
    expect(heard.teams).toEqual(["leadership", "operations"]);
    expect(heard.pains).toEqual([
      "scattered-tasks",
      "knowledge-silos",
      "status-chasing",
    ]);
  });

  test("with no known speaker, a card is owned by the person named in its quote", () => {
    const engine = talk(call);
    const status = engine
      .ranking()
      .find(r => r.useCaseId === "deliverables-on-time");
    expect(status?.ownerPersonId).toBe("kuba");
  });
});

describe("A live test call on one microphone (browser captions)", () => {
  const call = [
    "all right so we have the problem because we are needing someone to help us with the task organization can't creation",
    "we are slowing down on delivering to the prospects and this is something that is pretty problematic for us so we need the something that will organize our files could care deliver them as already package for the clients that will be something that we desperately need right now",
    "we are not sure about the way that and the AI agents of work today so we need something like an easy way to import our other or employees to use the AAA agent and we are not sure how to do it",
    "we need some more potential for being able to utilize AI agents and organize the work and we would love something like the transcription from calls and then being able to create a mini apps with agencies",
    "and currently we have an organization of 50 people and we try to grow but we have problems with the scaling",
    "and so at the same time we have a reason to believe that we have some people are motivated we like to catch them and understand what their problems with we are talking to them directly maybe the agent can actually tell us",
    "and my name is Victoria and I'm leading the business development report Department",
    "my name is Magdalena and I'm helping with the developer relations",
    "I'm trying to help with the Outreach and my name is Corey",
  ];
  test("every need he named finds a use case", () => {
    const ids = talk(call, { stageId: null, tools: [], pains: [] })
      .ranking()
      .map(r => r.useCaseId);
    for (const id of [
      "workflow-discovery",
      "ai-onboarding-team",
      "client-deliverable-packs",
      "requests-to-tasks",
      "fireflies-meeting-notes",
      "internal-tools-spaces",
      "pm-workspace-cleanup",
    ])
      expect(ids).toContain(id);
  });
  test("the three people who introduced themselves are on the map", () => {
    const people = talk(call).people();
    expect(people.map(p => [p.name, p.team])).toEqual([
      ["Victoria", "sales"],
      ["Magdalena", "marketing"],
      ["Corey", "sales"],
    ]);
    expect(people[0].role).toContain("lead");
  });
  test("50 people gives stage 8 from the headcount", () => {
    expect(talk(call, { stageId: null }).stageHint()).toMatchObject({
      stageId: 8,
      basis: "headcount",
    });
  });
});

describe("Imported transcripts with speaker names", () => {
  test("named speakers get their role and team from what they say", () => {
    const engine = createEngine(input);
    const say = (speaker: string, text: string, id: string) =>
      engine.addLine({
        id,
        text,
        speakerId: speaker.toLowerCase().replace(/ /g, "-"),
        speakerLabel: speaker,
        isConsultant: false,
        t: 0,
      });
    say("Ola Nowak", "I'm Ola, the founder. We're about 25 people.", "a");
    say(
      "Kuba Lis",
      "Kuba here, I run operations. I spend hours chasing people for status updates.",
      "b",
    );
    say(
      "Ewa Kos",
      "I'm not sure about AI agents, we tried a chatbot and it made things up.",
      "c",
    );
    expect(
      engine.people().map(p => [p.name, p.role, p.team, p.stance]),
    ).toEqual([
      ["Ola Nowak", "founder", "leadership", "neutral"],
      ["Kuba Lis", "operations lead", "operations", "neutral"],
      ["Ewa Kos", "", "other", "sceptic"],
    ]);
  });
});

describe("Introductions belong to the speaker when the call knows who is talking", () => {
  test("a known speaker saying another name adds no new person", () => {
    const engine = createEngine(input);
    engine.addLine({
      id: "a",
      text: "My name is Victoria and I'm leading sales.",
      speakerId: "ola-nowak",
      speakerLabel: "Ola Nowak",
      isConsultant: false,
      t: 0,
    });
    expect(engine.people().map(p => [p.name, p.role])).toEqual([
      ["Ola Nowak", "sales lead"],
    ]);
  });
  test("on one shared microphone, introductions are the only way to tell people apart", () => {
    const engine = createEngine(input);
    engine.addLine(mic("My name is Victoria and I'm leading sales.", "a"));
    expect(engine.people().map(p => p.name)).toEqual(["Victoria"]);
  });
});

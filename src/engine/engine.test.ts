// @ts-ignore Bun provides the native test module; no production dependency is required.
import { describe, expect, test } from "bun:test";
import {
  createEngine, createReplayTimingLogger, fillDrafts, has, measureReplay, norm,
} from "./engine";
import { loadDemoFixture } from "./seed-fixtures.test";
import type { EngineInput, LineIn } from "./types";

function fullReplay() {
  const fixture = loadDemoFixture();
  const engine = createEngine(fixture.input);
  for (const line of fixture.lines) engine.addLine(line);
  return { ...fixture, engine };
}
function clientLine(text: string, id = "custom", speakerId: string | null = "anna"): LineIn {
  return { id, text, speakerId, speakerLabel: speakerId ?? "Unknown speaker", isConsultant: false, t: 0 };
}

describe("05-matching-engine.md — eight exact seed acceptance tests", () => {
  // Keyword matching finds jobs described in other words, so l02's "wholesale ... warehouse"
  // already points to pallet planning. l03 still leads with the report.
  test("1. Nothing at l01; l02 keywords find wholesale planning; l03 puts live-revenue-board first", () => {
    const { input, lines } = loadDemoFixture();
    const engine = createEngine(input);
    expect(lines).toHaveLength(39);
    engine.addLine(lines[0]);
    expect(engine.ranking()).toEqual([]);
    engine.addLine(lines[1]);
    expect(engine.ranking().map(r => r.useCaseId)).toEqual(["wholesale-pallet-planning", "store-operations"]);
    const result = engine.addLine(lines[2]);
    expect(lines[2].id).toBe("l03");
    expect(lines[2].t).toBe(18);
    expect(engine.ranking()[0].useCaseId).toBe("live-revenue-board");
    expect(result.newSuggestionIds).toContain("live-revenue-board");
    expect(result.newSuggestionIds).toContain("sheet-watch");
  });

  test("2. Every consultant line produces no matches and no scored/people/hint changes", () => {
    const { input, lines } = loadDemoFixture();
    const engine = createEngine(input);
    for (const line of lines) {
      const before = { ranking: engine.ranking(), people: engine.people(), hint: engine.stageHint() };
      const result = engine.addLine(line);
      if (!line.isConsultant) continue;
      expect(result).toEqual({ matches: [], newSuggestionIds: [] });
      expect({ ranking: engine.ranking(), people: engine.people(), hint: engine.stageHint() }).toEqual(before);
    }
    expect(engine.people().some(p => p.id === "wiktor")).toBe(false);
  });

  test("3. Final top seven have the exact scores, hits and strongest evidence", () => {
    const { engine } = fullReplay();
    expect(engine.ranking().slice(0, 7).map(r =>
      [r.useCaseId, r.score, r.hits, r.strongestEvidence?.lineId],
    )).toEqual([
      ["live-revenue-board", 32, 6, "l03"],
      ["meeting-follow-ups", 31, 6, "l07"],
      ["shopify-late-orders", 30, 6, "l35"],
      ["hubspot-stale-contacts", 29, 6, "l27"],
      ["xero-overdue-reminders", 29, 6, "l20"],
      ["staff-onboarding-skill", 28, 6, "l30"],
      ["customer-service-triage", 27, 5, "l11"],
    ]);
    expect(engine.ranking().every(r => r.evidence.length <= 5)).toBe(true);
  });

  test("4. l35 has the exact six visible cards; l36 brings Xero back at rank three", () => {
    const { input, lines } = loadDemoFixture();
    const engine = createEngine(input);
    for (const line of lines) {
      engine.addLine(line);
      if (line.id === "l35") {
        expect(engine.panel().cards.map(r => r.useCaseId)).toEqual([
          "live-revenue-board", "shopify-late-orders", "meeting-follow-ups",
          "hubspot-stale-contacts", "staff-onboarding-skill", "customer-service-triage",
        ]);
      }
      if (line.id === "l36") expect(engine.ranking()[2].useCaseId).toBe("xero-overdue-reminders");
    }
  });

  test("5. l02 gives a stage 8 confirmation from exactly 'about 60 people' and full quote", () => {
    const { input, lines } = loadDemoFixture();
    const engine = createEngine(input);
    engine.addLine(lines[0]);
    expect(engine.stageHint()).toBeNull();
    engine.addLine(lines[1]);
    expect(engine.stageHint()).toEqual({
      stageId: 8, lineId: "l02", quote: lines[1].text, resolved: false,
      headcount: 60, matchedWords: "about 60 people", kind: "confirm", basis: "headcount",
    });
    const firstHint = engine.stageHint();
    for (const line of lines.slice(2)) engine.addLine(line);
    expect(engine.stageHint()).toEqual(firstHint);
  });

  test("6. Six exact people, stances, decision makers, concern and mentions", () => {
    const { engine, lines } = fullReplay();
    const people = engine.people();
    expect(people.map(p => [p.id, p.stance, p.decisionMaker])).toEqual([
      ["anna", "champion", true], ["tomasz", "champion", true],
      ["marta", "champion", false], ["kasia", "unknown", false],
      ["bartek", "unknown", false], ["piotr", "sceptic", false],
    ]);
    expect(people.find(p => p.id === "piotr")?.concerns).toBe(lines.find(l => l.id === "l23")?.text);
    expect(people.find(p => p.id === "kasia")).toMatchObject({ team: "customer-service", role: "customer service lead", spoke: false });
    expect(people.find(p => p.id === "kasia")?.mentions.map(m => m.lineId)).toEqual(["l13"]);
    expect(people.find(p => p.id === "bartek")).toMatchObject({ team: "warehouse", role: "warehouse manager", spoke: false });
    expect(people.find(p => p.id === "bartek")?.mentions.map(m => m.lineId)).toEqual(["l15", "l31"]);
    expect(people.find(p => p.id === "tomasz")?.mentions.some(m => m.lineId === "l03")).toBe(false);
    expect(people.find(p => p.id === "anna")?.gains).toBe(
      "Could gain: Live revenue board and Monday numbers; Meeting actions with owners and deadlines",
    );
  });

  test("7. Get to work with no pins proposes top two, both owned by Anna; drafts are filled", () => {
    const { engine, input } = fullReplay();
    expect(engine.workProposals()).toEqual([
      { useCaseId: "live-revenue-board", ownerPersonId: "anna", status: "proposed" },
      { useCaseId: "meeting-follow-ups", ownerPersonId: "anna", status: "proposed" },
    ]);
    const anna = engine.people().find(p => p.id === "anna")!;
    for (const proposal of engine.workProposals()) {
      const drafts = fillDrafts(input, input.useCases.find(u => u.id === proposal.useCaseId)!, anna);
      expect(drafts.viktorPrompt).toContain("Northbeam Furniture");
      expect(drafts.slackIntro.startsWith("Hi Anna,")).toBe(true);
      expect(JSON.stringify(drafts)).not.toContain("{{");
    }
  });

  test("8. JSON snapshot restored on a fresh engine gives identical ranking and people", () => {
    const { engine, input } = fullReplay();
    const snapshot = JSON.parse(JSON.stringify(engine.snapshot()));
    const restored = createEngine(input);
    restored.restore(snapshot);
    expect(restored.ranking()).toEqual(engine.ranking());
    expect(restored.people()).toEqual(engine.people());
    expect(restored.stageHint()).toEqual(engine.stageHint());
    expect(restored.workProposals()).toEqual(engine.workProposals());
    expect(restored.snapshot()).toEqual(snapshot);
  });
});

describe("Matching contracts and regression coverage", () => {
  test("normalisation follows the literal spec; words, plurals, apostrophes and hyphens stay distinct", () => {
    expect(norm("  We’re, ABOUT 60 people!  ")).toBe(" we're about 60 people ");
    expect(has(norm("reminders"), "reminder")).toBe(false);
    expect(has(norm("reminders"), "reminders")).toBe(true);
    expect(has(norm("pre-onboarding"), "onboarding")).toBe(false);
    expect(has(norm("Shopify—HubSpot"), "shopify hubspot")).toBe(true);
  });

  test("client pains/tools/stage never make a card visible without a trigger", () => {
    const { input } = loadDemoFixture();
    const engine = createEngine(input);
    engine.addLine(clientLine("By hand, manually. Which number is right?"));
    // 'which number is right' IS a trigger; the rest of the manual-reporting use cases stay hidden.
    expect(engine.ranking().map(r => r.useCaseId)).toEqual(["live-revenue-board"]);
    const onlyPains = createEngine(input);
    onlyPains.addLine(clientLine("By hand, manually."));
    expect(onlyPains.ranking()).toEqual([]);
    expect(onlyPains.snapshot().scores["live-revenue-board"].hits).toBe(0);
    expect(onlyPains.snapshot().scores["live-revenue-board"].pains).toEqual(["manual-reporting"]);
    // firstT is when *any* evidence arrived, even before visibility.
    onlyPains.addLine({ ...clientLine("sales report", "later"), t: 20 });
    expect(onlyPains.ranking()[0].firstT).toBe(0);
  });

  test("all original-text highlight offsets are valid, nonoverlapping, merged with all refs", () => {
    const { input, lines } = loadDemoFixture();
    const engine = createEngine(input);
    for (const line of lines) {
      const { matches } = engine.addLine(line);
      for (let i = 0; i < matches.length; i++) {
        const m = matches[i];
        expect(m.start).toBeGreaterThanOrEqual(0);
        expect(m.end).toBeLessThanOrEqual(line.text.length);
        expect(line.text.slice(m.start, m.end).trim().length).toBeGreaterThan(0);
        if (i) expect(matches[i - 1].end).toBeLessThanOrEqual(m.start);
      }
      if (line.id === "l03") {
        const sales = matches.find(m => line.text.slice(m.start, m.end) === "weekly sales report")!;
        expect(sales.refs).toContainEqual({ kind: "trigger", ref: "live-revenue-board" });
        expect(sales.refs).toContainEqual({ kind: "team", ref: "sales" });
        const google = matches.find(m => line.text.slice(m.start, m.end) === "Google Sheet")!;
        expect(google.refs).toContainEqual({ kind: "tool", ref: "google-workspace" });
        expect(google.refs).toContainEqual({ kind: "trigger", ref: "sheet-watch" });
      }
    }
    const punctuation = createEngine(input).addLine(clientLine("A Google,   Sheet with BY—HAND numbers."));
    expect(punctuation.matches.map(m => "A Google,   Sheet with BY—HAND numbers.".slice(m.start, m.end)))
      .toContain("Google,   Sheet");
  });

  test("hits cap at six, trigger repeats count once, evidence retains last five and earliest best", () => {
    const { input } = loadDemoFixture();
    const engine = createEngine(input);
    engine.addLine(clientLine("Every Monday, weekly sales report, sales report. By hand.", "best"));
    for (let i = 0; i < 9; i++) engine.addLine(clientLine("sales report sales report", `repeat-${i}`));
    const row = engine.ranking().find(r => r.useCaseId === "live-revenue-board")!;
    expect(row.hits).toBe(6);
    expect(row.evidence).toHaveLength(5);
    expect(row.evidence.map(e => e.lineId)).toEqual(["repeat-4", "repeat-5", "repeat-6", "repeat-7", "repeat-8"]);
    expect(row.strongestEvidence?.lineId).toBe("best");
    expect(row.ownerPersonId).toBe("anna");
    const one = createEngine(input);
    one.addLine(clientLine("sales report sales report sales report"));
    expect(one.ranking()[0].hits).toBe(1);
    one.addLine(clientLine("sales report", "tie", "marta"));
    expect(one.ranking()[0].strongestEvidence?.lineId).toBe("custom");
  });

  test("ranking tie breaks on hits, firstT, then id; evidence-free library pins remain visible", () => {
    const { input } = loadDemoFixture();
    const base = input.useCases[0];
    const make = (id: string, triggers: string[]) => ({
      ...base, id, triggers, pains: [], tools: [], stages: [],
    });
    const custom: EngineInput = { ...input, useCases: [
      make("z", ["older"]), make("b", ["newer"]), make("a", ["newer"]),
    ] };
    const engine = createEngine(custom);
    engine.addLine(clientLine("older", "older"));
    engine.addLine({ ...clientLine("newer", "newer"), t: 2 });
    // The newest evidence gets the larger recency lift; once both have aged, ties break as before.
    expect(engine.ranking().map(r => r.useCaseId)).toEqual(["a", "b", "z"]);
    engine.addLine({ ...clientLine("nothing here", "filler"), t: 3 });
    expect(engine.ranking().map(r => r.useCaseId)).toEqual(["z", "a", "b"]);
    const library = createEngine(input);
    library.setSuggestion({ useCaseId: "bug-triage", status: "pinned", pinnedAt: 1 });
    expect(library.ranking()).toEqual([]);
    expect(library.panel().cards[0]).toMatchObject({ useCaseId: "bug-triage", hits: 0, ownerPersonId: null });
    expect(library.workProposals()).toEqual([{ useCaseId: "bug-triage", ownerPersonId: null, status: "proposed" }]);
  });

  test("dismissals, pin order, six-card cap, next six and on-board/unpin behavior", () => {
    const { engine } = fullReplay();
    engine.setSuggestion({ useCaseId: "sheet-watch", status: "pinned", pinnedAt: 2 });
    engine.setSuggestion({ useCaseId: "supplier-follow-ups", status: "pinned", pinnedAt: 1 });
    engine.setSuggestion({ useCaseId: "live-revenue-board", status: "dismissed" });
    const panel = engine.panel();
    expect(panel.cards).toHaveLength(6);
    expect(panel.cards.slice(0, 2).map(r => r.useCaseId)).toEqual(["supplier-follow-ups", "sheet-watch"]);
    expect(engine.ranking().some(r => r.useCaseId === "live-revenue-board")).toBe(false);
    expect(panel.more).toHaveLength(6);
    expect(panel.more.some(r => panel.cards.some(c => c.useCaseId === r.useCaseId))).toBe(false);
    expect(engine.workProposals().map(p => p.useCaseId)).toEqual(["sheet-watch", "supplier-follow-ups"]);
    engine.setSuggestion({ useCaseId: "sheet-watch", status: "agreed" });
    expect(engine.panel().cards.some(r => r.useCaseId === "sheet-watch")).toBe(true);
    engine.setSuggestion({ useCaseId: "sheet-watch", status: "agreed", panelPinned: false });
    expect(engine.snapshot().selections.find(s => s.useCaseId === "sheet-watch")?.status).toBe("agreed");
  });

  test("known first-name mentions are case-sensitive; unknown mic speech creates no person", () => {
    const { input, lines } = loadDemoFixture();
    const engine = createEngine(input);
    for (const line of lines.slice(0, 4)) engine.addLine(line);
    expect(engine.people().find(p => p.id === "tomasz")?.mentions).toEqual([]);
    engine.addLine(clientLine("tomasz and Tomasz and Tomasz", "names", null));
    expect(engine.people().find(p => p.id === "tomasz")?.mentions.map(m => m.lineId)).toEqual(["names"]);
    const mic = createEngine(input);
    mic.addLine(clientLine("We have late orders. That would be great.", "mic", null));
    expect(mic.people()).toEqual([]);
    expect(mic.ranking()[0].ownerPersonId).toBeNull();
  });

  test("consultant-edited stances/text survive new lines, snapshot and new-session merge", () => {
    const { engine, input, lines } = fullReplay();
    engine.editPerson("piotr", { stance: "neutral", concerns: "", gains: "My own gain", nextMove: "Discuss approval" });
    engine.addLine(clientLine("We tried. I'm not sure.", "extra", "piotr"));
    const piotr = engine.people().find(p => p.id === "piotr")!;
    expect(piotr).toMatchObject({
      stance: "neutral", stanceSource: "consultant", concerns: "",
      gains: "My own gain", nextMove: "Discuss approval",
    });
    const restored = createEngine(input);
    restored.restore(JSON.parse(JSON.stringify(engine.snapshot())));
    expect(restored.people()).toEqual(engine.people());
    const nextSession = createEngine({
      ...input, sessionId: "session-two", existingPeople: engine.people(),
      editedPersonFields: { piotr: ["concerns", "gains", "nextMove"] },
    });
    for (const line of lines) nextSession.addLine(line);
    expect(nextSession.people().find(p => p.id === "piotr")).toMatchObject({
      stance: "neutral", stanceSource: "consultant", concerns: "", gains: "My own gain", nextMove: "Discuss approval",
    });
    const bartek = nextSession.people().find(p => p.id === "bartek")!;
    expect(bartek.mentions).toHaveLength(4);
    expect(new Set(bartek.mentions.map(m => `${m.sessionId}/${m.lineId}`)).size).toBe(4);
  });

  test("headcount number words, first-only, switch, exclusion and original matched words", () => {
    const { input } = loadDemoFixture();
    for (const [text, n, stage] of [
      ["We have about sixty people now.", 60, 8],
      ["Our team of twenty does this.", 20, 7],
      ["We have a hundred employees.", 100, 9],
      ["There are around 300 staff.", 300, 10],
    ] as const) {
      const engine = createEngine(input);
      engine.addLine(clientLine(text));
      expect(engine.stageHint()?.headcount).toBe(n);
      expect(engine.stageHint()?.stageId).toBe(stage);
      expect(engine.stageHint()?.kind).toBe(stage === 8 ? "confirm" : "switch");
      expect(text).toContain(engine.stageHint()!.matchedWords);
      const first = engine.stageHint();
      engine.addLine(clientLine("We have about 15 people.", "second"));
      expect(engine.stageHint()).toEqual(first);
    }
    const excluded = createEngine(input);
    excluded.addLine(clientLine("Four people in sales, plus me."));
    expect(excluded.stageHint()).toBeNull();
    excluded.addLine(clientLine("There are 60 people in the warehouse.", "excluded"));
    expect(excluded.stageHint()).toBeNull();
    excluded.addLine(clientLine("Now about sixty people total.", "accepted"));
    expect(excluded.stageHint()?.matchedWords).toBe("about sixty people");
  });

  test("fallback draft templates, labels, English tool list and default owner", () => {
    const { input } = loadDemoFixture();
    const supplier = input.useCases.find(u => u.id === "supplier-follow-ups")!;
    const result = fillDrafts(input, supplier);
    expect(result.skillOutline).toBe(`Skill: supplier-follow-ups
- What Viktor does: ${supplier.summary}
- Tools: Google Workspace and Slack
- First step: ${supplier.firstStep}
- Approval: a person at Northbeam Furniture approves anything sent outside the company
- Output: a post in the Operations channel in Slack`);
    expect(result.slackIntro).toBe(`Hi team, we're starting with Viktor on one thing for Operations: ${supplier.title}. ${supplier.summary} First step: ${supplier.firstStep} Reply here with any questions.`);
    const noMatchingTools = fillDrafts(input, { ...supplier, tools: ["github"] });
    expect(noMatchingTools.skillOutline).toContain("Slack, Google Workspace, HubSpot, Shopify and Xero");
    const custom = fillDrafts(input, {
      ...supplier,
      drafts: { ...supplier.drafts, viktorPrompt: "{{consultant.name}}: {{useCase.id}} / {{team}}" },
    });
    expect(custom.viktorPrompt).toBe("Wiktor: supplier-follow-ups / Operations");
  });

  test("partial snapshot resumes identically, duplicate ids are harmless, getters are detached", () => {
    const { engine: full, input, lines } = fullReplay();
    const partial = createEngine(input);
    for (const line of lines.slice(0, 20)) partial.addLine(line);
    const restored = createEngine(input);
    const snapshot = partial.snapshot();
    restored.restore(snapshot);
    snapshot.scores["live-revenue-board"].hits = 999;
    restored.addLine(lines[19]);
    for (const line of lines.slice(20)) restored.addLine(line);
    expect(restored.ranking()).toEqual(full.ranking());
    expect(restored.people()).toEqual(full.people());
    restored.ranking()[0].evidence.length = 0;
    restored.people()[0].name = "Mutated";
    expect(restored.ranking()).toEqual(full.ranking());
    expect(restored.people()).toEqual(full.people());
    expect(() => createEngine({ ...input, client: { ...input.client, id: "different" } }).restore(restored.snapshot())).toThrow();
  });

  test("39-line Bun timing is logged and browser-callable one-shot logger logs only once", () => {
    const { input, lines } = loadDemoFixture();
    const logs: string[] = [];
    const once = createReplayTimingLogger();
    const result = once(input, lines, s => { logs.push(s); console.info(s); });
    const again = once(input, lines, s => logs.push(s));
    expect(logs).toHaveLength(1);
    expect(again).toEqual(result);
    expect(result.lineCount).toBe(39);
    expect(result.totalMs).toBeGreaterThan(0);
    const runs = Array.from({ length: 20 }, () => measureReplay(input, lines).totalMs).sort((a, b) => a - b);
    console.info(`[Call Companion matcher Bun] 20 fresh-engine replays: min ${runs[0].toFixed(3)} ms; median ${((runs[9] + runs[10]) / 2).toFixed(3)} ms; max ${runs[19].toFixed(3)} ms`);
    expect(result.under50Ms).toBe(true);
    expect(runs[19]).toBeLessThan(50);
  });
});

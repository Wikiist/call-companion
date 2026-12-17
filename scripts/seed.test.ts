import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  demoCall,
  demoClient,
  questions,
  stages,
  useCases,
  validateSeeds,
  vocab,
} from "../src/cc/seed";

describe("Foundation seed assets", () => {
  test("all six files are byte-identical to the fixed spec", () => {
    const source = process.env.CC_SEED_SOURCE ?? "docs/spec/assets";
    for (const file of [
      "stages",
      "vocab",
      "use-cases",
      "intake-questions",
      "demo-client",
      "demo-call",
    ]) {
      expect(
        readFileSync(`src/cc/assets/${file}.json`).equals(
          readFileSync(`${source}/${file}.json`),
        ),
      ).toBe(true);
    }
  });
  test("all ids, references, sources, speakers and timestamps validate", () =>
    expect(validateSeeds()).toEqual([]));
  test("validation catches malformed seeds without throwing", () => {
    const data = structuredClone({
      stages,
      vocab,
      useCases,
      questions,
      demoClient,
      demoCall,
    });
    data.useCases[0].teams.push("missing");
    data.useCases[0].proof.url = null as unknown as string;
    data.demoCall.lines[1].t = 0;
    data.demoCall.lines[0].speakerId = "missing";
    data.vocab.teams.push(data.vocab.teams[0]);
    const errors = validateSeeds(data);
    expect(errors.some(e => e.includes("unknown teams"))).toBe(true);
    expect(errors.some(e => e.includes("source URL missing"))).toBe(true);
    expect(errors.some(e => e.includes("time must increase"))).toBe(true);
    expect(errors.some(e => e.includes("unknown speaker"))).toBe(true);
    expect(errors.some(e => e.includes("duplicate ids"))).toBe(true);
  });
  test("demo is Northbeam, stage 8 confirmed with no session", () => {
    expect(demoClient.id).toBe("northbeam");
    expect(demoClient.stageId).toBe(8);
    expect(demoClient.stageConfirmed).toBe(true);
    // 33 seed use cases plus 28 from the catalog (src/cc/catalog/use-cases-more.json).
    expect(useCases).toHaveLength(61);
    expect(stages).toHaveLength(10);
    expect(demoCall.lines).toHaveLength(39);
  });
});

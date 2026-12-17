import { describe, expect, test } from "bun:test";
import { filterUseCases } from "../src/cc/libraryModel";
import { useCases } from "../src/cc/seed";

const all = { stage: null, teams: [], tools: [], query: "" };
describe("Library filters", () => {
  test("61 cases (33 seed + 28 catalog) and stage 8 subset", () => {
    expect(filterUseCases(all)).toHaveLength(61);
    expect(filterUseCases({ ...all, stage: 8 })).toEqual(
      useCases.filter(c => c.stages.includes(8)),
    );
    expect(filterUseCases({ ...all, stage: 8 })).toHaveLength(54);
  });
  test("case insensitive Xero, trimmed, clear", () => {
    const found = filterUseCases({ ...all, query: " XERO " });
    expect(found.length).toBeGreaterThan(0);
    expect(
      found.every(c =>
        [c.title, c.summary, c.proof.customer, ...c.tools]
          .join(" ")
          .toLowerCase()
          .includes("xero"),
      ),
    ).toBe(true);
    expect(filterUseCases(all)).toHaveLength(61);
  });
  test("AND across groups, OR within", () => {
    expect(
      filterUseCases({
        ...all,
        teams: ["sales", "finance"],
        tools: ["xero"],
        stage: 8,
      }),
    ).toEqual(
      useCases.filter(
        c =>
          c.stages.includes(8) &&
          c.teams.some(t => ["sales", "finance"].includes(t)) &&
          c.tools.includes("xero"),
      ),
    );
  });
  test("empty and customer search", () => {
    expect(filterUseCases({ ...all, query: "zzzznotfound" })).toHaveLength(0);
    expect(filterUseCases({ ...all, query: "TWL" }).length).toBeGreaterThan(0);
  });
});

// @ts-ignore Bun provides the native test module; no production dependency is required.
import { describe, expect, test } from "bun:test";
import { parseTranscript } from "../cc/transcriptSources";

describe("Pasted transcripts keep who said what", () => {
  test("reads 'Name: text', '[time] Name: text' and 'Name (time): text'", () => {
    expect(
      parseTranscript(`Anna Kowalczyk: We're about 60 people.
[00:42] Tomasz: Monday reports are by hand.
Piotr Zieliński (01:05): I don't trust chatbots.`),
    ).toEqual([
      { speaker: "Anna Kowalczyk", text: "We're about 60 people.", t: null },
      { speaker: "Tomasz", text: "Monday reports are by hand.", t: 42 },
      { speaker: "Piotr Zieliński", text: "I don't trust chatbots.", t: 65 },
    ]);
  });
  test("reads the note-taker layout: a name and time line, then the text", () => {
    expect(
      parseTranscript(`Marta Nowak  01:13
Most of my day is orders.
Customers email to ask where their order is.`),
    ).toEqual([
      { speaker: "Marta Nowak", text: "Most of my day is orders.", t: 73 },
      {
        speaker: "Marta Nowak",
        text: "Customers email to ask where their order is.",
        t: null,
      },
    ]);
  });
  test("lines without a speaker keep speaker null", () => {
    expect(
      parseTranscript("we build the weekly sales report by hand")[0].speaker,
    ).toBeNull();
  });
});

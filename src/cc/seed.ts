import demoCall from "./assets/demo-call.json";
import demoClient from "./assets/demo-client.json";
import questions from "./assets/intake-questions.json";
import stages from "./assets/stages.json";
import useCases from "./assets/use-cases.json";
import vocab from "./assets/vocab.json";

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

import { useCases } from "./seed";
export type Filters = {
  stage: number | null;
  teams: string[];
  tools: string[];
  query: string;
};
export function filterUseCases({ stage, teams, tools, query }: Filters) {
  const q = query.trim().toLowerCase();
  return useCases.filter(
    c =>
      (stage === null || c.stages.includes(stage)) &&
      (!teams.length || c.teams.some(t => teams.includes(t))) &&
      (!tools.length || c.tools.some(t => tools.includes(t))) &&
      (!q ||
        [c.title, c.summary, c.proof.customer ?? "", ...c.tools]
          .join(" ")
          .toLowerCase()
          .includes(q)),
  );
}

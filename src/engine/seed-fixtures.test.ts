/** Test-only loader. These JSON files are verbatim skill assets, never engine constants. */
import stages from "../cc/assets/stages.json";
import vocab from "../cc/assets/vocab.json";
import client from "../cc/assets/demo-client.json";
import demoCall from "../cc/assets/demo-call.json";
import useCases from "../cc/assets/use-cases.json";
import type { EngineInput, LineIn, Stage, StageId, UseCase } from "./types";

function parseStageId(id: number): StageId {
  if (id === 1 || id === 2 || id === 3 || id === 4 || id === 5
    || id === 6 || id === 7 || id === 8 || id === 9 || id === 10) return id;
  throw new Error(`Invalid seed stage id: ${id}`);
}
function parseProofType(type: string): UseCase["proof"]["type"] {
  if (type === "customer-story" || type === "viktor-page" || type === "consultant-idea") return type;
  throw new Error(`Invalid seed proof type: ${type}`);
}

export function loadDemoFixture(): { input: EngineInput; lines: LineIn[] } {
  const speakers = demoCall.speakers;
  const byId = new Map(speakers.map(s => [s.id, s]));
  const input: EngineInput = {
    client: { ...client, stageId: parseStageId(client.stageId) },
    vocab,
    stages: stages.map((stage): Stage => {
      if (stage.openingQuestions.length !== 3) {
        throw new Error(`Stage ${stage.id}: expected exactly three opening questions`);
      }
      return {
        ...stage,
        id: parseStageId(stage.id),
        openingQuestions: [
          stage.openingQuestions[0], stage.openingQuestions[1], stage.openingQuestions[2],
        ],
      };
    }),
    useCases: useCases.map((useCase): UseCase => ({
      ...useCase,
      stages: useCase.stages.map(parseStageId),
      proof: { ...useCase.proof, type: parseProofType(useCase.proof.type) },
    })),
    speakers,
    sessionId: demoCall.id,
  };
  return {
    input: structuredClone(input),
    lines: demoCall.lines.map(line => {
      const speaker = byId.get(line.speakerId);
      if (!speaker) throw new Error(`Unknown demo speaker: ${line.speakerId}`);
      return { ...line, speakerLabel: speaker.name, isConsultant: speaker.isConsultant };
    }),
  };
}

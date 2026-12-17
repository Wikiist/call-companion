/** Framework-free matching contracts. Seed/working field names follow 04-data-model.md. */
export type StageId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export interface Stage {
  id: StageId;
  name: string;
  size: string;
  headcountMin: number | null;
  headcountMax: number | null;
  blockers: string;
  needs: string;
  valueFraming: string;
  openingQuestions: [string, string, string];
}
export interface VocabTerm {
  id: string; label: string; phrases: string[];
  /** Integration category (tools only), e.g. "project-management". */
  category?: string;
}
export interface Vocab { teams: VocabTerm[]; tools: VocabTerm[]; pains: VocabTerm[] }
export interface UseCase {
  id: string;
  title: string;
  summary: string;
  teams: string[];
  tools: string[];
  stages: StageId[];
  pains: string[];
  triggers: string[];
  proof: {
    type: "customer-story" | "viktor-page" | "consultant-idea";
    customer: string | null; stat: string | null; url: string | null;
  };
  firstStep: string;
  drafts: { viktorPrompt: string; skillOutline: string | null; slackIntro: string | null };
  /** Extra words people use for this job; they join the title, summary and triggers in keyword matching. */
  keywords?: string[];
  /** Integration categories this works with: any app of these categories heard on the call counts as a tool match. */
  categories?: string[];
}
/** Only these Client fields are read; full persisted Client records are accepted structurally. */
export interface EngineClient {
  id: string;
  name: string;
  tools: string[];
  pains: string[];
  stageId: StageId | null;
}
export interface Speaker {
  id: string; name: string; role: string; team: string; isConsultant: boolean;
}
export interface LineIn {
  id: string;
  speakerId: string | null;
  speakerLabel: string;
  isConsultant: boolean;
  t: number;
  text: string;
}
export type MatchKind = "trigger" | "tool" | "pain" | "team";
export interface MatchRef { kind: MatchKind; ref: string }
export interface TranscriptMatch extends MatchRef {
  start: number;
  end: number;
  /** All overlapping detections, for the merged span's tooltip. */
  refs: MatchRef[];
}
export interface LineResult { matches: TranscriptMatch[]; newSuggestionIds: string[] }
export interface Evidence { lineId: string; quote: string; ref: string; weight: number }
export interface RankedSuggestion {
  useCaseId: string; score: number; hits: number; firstT: number | null;
  evidence: Evidence[];
  /** Retained independently from the five most recent evidence items. */
  strongestEvidence: Evidence | null;
  ownerPersonId: string | null;
}
export type Stance = "champion" | "neutral" | "sceptic" | "unknown";
export type EditablePersonField = "gains" | "concerns" | "nextMove";
export interface Mention {
  lineId: string; quote: string; t: number;
  /** Strip only at the persistence adapter if the DB stores session separately. */
  sessionId?: string;
}
export interface PersonDraft {
  id: string; clientId: string; name: string; role: string; team: string;
  spoke: boolean; stance: Stance; stanceSource: "engine" | "consultant";
  gains: string; concerns: string; nextMove: string;
  mentions: Mention[]; reportsTo: string | null;
  decisionMaker: boolean;
}
export type ExistingPerson = Omit<PersonDraft, "decisionMaker"> & { decisionMaker?: boolean };
export interface StageHint {
  stageId: StageId;
  lineId: string;
  quote: string;
  resolved: boolean;
  /** Null when the stage came from what the client said about the business, not a headcount. */
  headcount: number | null;
  matchedWords: string;
  kind: "confirm" | "switch";
  basis: "headcount" | "signals";
}
/** Phrases that point to a stage without a headcount (first customers, freelancers, department heads...). */
export interface StageSignal { stageId: StageId; phrases: string[] }
export type SuggestionStatus = "new" | "pinned" | "dismissed" | "proposed" | "agreed" | "started";
export interface SuggestionSelection {
  useCaseId: string;
  status: SuggestionStatus;
  /** Numeric ordinal or ISO timestamp; undefined falls back to insertion order. */
  pinnedAt?: string | number | null;
  /** On-board cards can be unpinned without being removed from the board. */
  panelPinned?: boolean;
}
export interface EngineInput {
  client: EngineClient; vocab: Vocab; useCases: UseCase[]; stages: Stage[];
  speakers?: Speaker[];
  existingPeople?: ExistingPerson[];
  /** Supply the real call session id when merging across sessions. */
  sessionId?: string;
  /** Existing non-empty fields are conservatively protected, even without this map. */
  editedPersonFields?: Record<string, EditablePersonField[]>;
  suggestions?: SuggestionSelection[];
  stageSignals?: StageSignal[];
}
export interface ScoreState {
  hits: number; pains: string[]; firstT: number | null; evidence: Evidence[];
  best: Evidence | null;
  /** Tools and teams heard on the call that this use case works with. */
  tools?: string[]; teams?: string[];
  /** Lines where only a named tool plus one word matched: shown, but weighed lightly. */
  soft?: number;
  /** Client-line number of the latest evidence, for the recency boost. */
  last?: number;
}
export interface PersonState {
  person: PersonDraft;
  stanceTotal: number;
  lowestLineStance: number | null;
  lowestLine: string;
  protectedFields: EditablePersonField[];
}
export interface EngineState {
  version: 1;
  clientId: string;
  sessionId: string;
  scores: Record<string, ScoreState>;
  persons: PersonState[];
  lineSpeakers: Record<string, string | null>;
  processedLineIds: string[];
  hint: StageHint | null;
  headcountSeen: boolean;
  selections: SuggestionSelection[];
  /** Client lines processed so far. */
  clientLines?: number;
  /** Keyword stems of the previous line, used as context for the next one. */
  context?: string[];
  /** Tools named on the call, in order. */
  heard?: string[];
  /** Pain and team ids heard on the call, in order. */
  heardPains?: string[];
  heardTeams?: string[];
  /** Stage signal phrases heard, by stage id. */
  stageVotes?: Record<string, string[]>;
}
export interface PanelResult { cards: RankedSuggestion[]; more: RankedSuggestion[] }
export interface WorkProposal { useCaseId: string; ownerPersonId: string | null; status: "proposed" }
export interface FilledDrafts { viktorPrompt: string; skillOutline: string; slackIntro: string }
export interface TimingResult { lineCount: number; totalMs: number; maxLineMs: number; under50Ms: boolean }
export interface MatchingEngine {
  addLine(line: LineIn): LineResult;
  ranking(): RankedSuggestion[];
  people(): PersonDraft[];
  stageHint(): StageHint | null;
  snapshot(): EngineState;
  restore(state: EngineState): void;
  panel(): PanelResult;
  setSuggestion(selection: SuggestionSelection): void;
  workProposals(): WorkProposal[];
  /** Tool ids named on the call so far, in the order they were first heard. */
  toolsHeard(): string[];
  /** Everything the call has told us about the client so far: tools, teams and pains, in order. */
  heard(): { tools: string[]; teams: string[]; pains: string[] };
  editPerson(id: string, patch: Partial<Pick<PersonDraft, "stance" | EditablePersonField>>): void;
}

import { useMutation, useQuery } from "convex/react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { type LiveData, type LiveSuggestion, useLiveStore } from "./liveStore";
import { type Client, createDemoClient } from "./seed";

/** People map top row (05-matching-engine.md, "Decision makers"). */
export const isDecisionMaker = (role: string) =>
  /\b(?:CEO|COO|CFO|founder|owner|director|head)\b/i.test(role);

export type LibrarySuggestion = LiveSuggestion;

export type IntakeAnswer = {
  id: string;
  clientId: string;
  questionId: string;
  answer: string;
  skipped: boolean;
  createdAt: string;
};
type State = {
  live: ReturnType<typeof useLiveStore>;
  answers: IntakeAnswer[];
  answer: (answer: IntakeAnswer) => void;
  activeId: string;
  setActiveId: (id: string) => void;
  suggestions: LibrarySuggestion[];
  pin: (clientId: string, useCaseId: string) => void;
  clients: Client[];
  ready: boolean;
  saving: boolean;
  reset: () => void;
  remove: (id: string) => void;
  save: (client: Client) => void;
};
const Context = createContext<State | null>(null);
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [activeId, setActiveId] = useState("northbeam");
  const remote = useQuery(api.workspace.load);
  const pinRemote = useMutation(api.workspace.pinFromLibrary);
  const answerRemote = useMutation(api.workspace.answerIntake);
  const [answers, setAnswers] = useState<IntakeAnswer[]>([]);
  const [suggestions, setSuggestions] = useState<LibrarySuggestion[]>([]);
  const saveLiveRemote = useMutation(api.workspace.saveLive);
  const seed = useMutation(api.workspace.seed),
    saveClient = useMutation(api.workspace.saveClient),
    deleteClient = useMutation(api.workspace.deleteClient);
  const [clients, setClients] = useState<Client[]>([]),
    [ready, setReady] = useState(false),
    [saving, setSaving] = useState(false);
  const started = useRef(false),
    pending = useRef(0),
    alive = useRef(true);
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const enqueue = useCallback((task: () => Promise<unknown>) => {
    pending.current++;
    setSaving(true);
    queue.current = queue.current.then(async () => {
      // 04-data-model.md: retry with backoff 1 s, 3 s, 10 s. After that, give up on this
      // write so one rejected save never blocks every later save in the queue.
      const backoff = [1000, 3000, 10000];
      for (let attempt = 0; ; attempt++) {
        try {
          await task();
          break;
        } catch (error) {
          if (!alive.current) break;
          if (attempt >= backoff.length) {
            console.error("[Call Companion] save failed", error);
            toast(
              "Couldn't save a change. Reload the page to check your data.",
            );
            break;
          }
          toast("Couldn't save. Retrying…");
          await new Promise(resolve => setTimeout(resolve, backoff[attempt]));
        }
      }
      pending.current--;
      if (alive.current) setSaving(pending.current > 0);
    });
  }, []);
  const live = useLiveStore(clients, suggestions, setSuggestions, data =>
    enqueue(() =>
      saveLiveRemote({
        ...data,
        // Pick the validated fields only: an extra field makes Convex reject the whole save.
        suggestions: data.suggestions.map(
          ({
            id,
            clientId,
            sessionId,
            useCaseId,
            score,
            status,
            pinnedAt,
            firstSeenAt,
            evidence,
            ownerPersonId,
            boardOrder,
            draftEdits,
          }) => ({
            id,
            clientId,
            sessionId,
            useCaseId,
            score,
            status,
            pinnedAt,
            firstSeenAt,
            evidence: evidence.map(({ lineId, quote, ref }) => ({
              lineId,
              quote,
              ref,
            })),
            ownerPersonId,
            boardOrder,
            draftEdits,
          }),
        ),
        lines: data.lines.map(l => ({
          ...l,
          matches: l.matches.map(({ start, end, kind, ref }) => ({
            start,
            end,
            kind,
            ref,
          })),
        })),
        people: data.people.map(({ decisionMaker: _decisionMaker, ...p }) => ({
          ...p,
          mentions: p.mentions.map(({ lineId, quote, t }) => ({
            lineId,
            quote,
            t,
          })),
        })),
      }),
    ),
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: hydrate runs once per load (started ref); live.hydrate is a new function every render.
  useEffect(() => {
    if (remote && !started.current) {
      started.current = true;
      // Database rows carry _id, _creationTime and userId; the mutations' validators reject them.
      setSuggestions(
        remote.suggestions.map(({ _id, _creationTime, userId, ...s }) => s),
      );
      setAnswers(
        remote.answers.map(({ _id, _creationTime, userId, ...a }) => a),
      );
      live.hydrate({
        sessions: remote.sessions.map(
          ({ _id, _creationTime, userId, ...s }) => s,
        ),
        lines: remote.lines.map(({ _id, _creationTime, userId, ...l }) => ({
          ...l,
          matches: l.matches.map(m => ({
            ...m,
            refs: [{ kind: m.kind, ref: m.ref }],
          })),
        })),
        people: remote.people.map(
          ({ _id, _creationTime, userId, ...person }) => ({
            ...person,
            decisionMaker: isDecisionMaker(person.role),
          }),
        ),
      } as LiveData);
      if (remote.seeded) {
        setClients(
          remote.clients.map(
            ({ _id, _creationTime, userId, ...client }) => client,
          ),
        );
      } else {
        setClients([createDemoClient()]);
        enqueue(() => seed({}));
      }
      setReady(true);
    }
  }, [remote, enqueue, seed]);
  // UI is memory-first; the serial queue never replaces local edits with old query results.
  const pin = (clientId: string, useCaseId: string) => {
    if (
      suggestions.some(
        s =>
          s.clientId === clientId &&
          s.useCaseId === useCaseId &&
          ["pinned", "proposed", "agreed", "started"].includes(s.status),
      )
    ) {
      toast("Already pinned for this client");
      return;
    }
    const id = crypto.randomUUID();
    setSuggestions(s => [
      ...s,
      {
        id,
        clientId,
        useCaseId,
        status: "pinned",
        sessionId: null,
        evidence: [],
        score: 0,
        pinnedAt: new Date().toISOString(),
        firstSeenAt: null,
        ownerPersonId: null,
        boardOrder: null,
        draftEdits: {},
      },
    ]);
    enqueue(() => pinRemote({ clientId, useCaseId, id }));
    const name =
      clients.find(c => c.id === clientId)?.name.replace(/ Furniture$/, "") ??
      "Client";
    toast(`Pinned to ${name}'s work board`);
  };
  const reset = () => {
    live.clear();
    setAnswers([]);
    setSuggestions([]);
    setClients([createDemoClient()]);
    enqueue(() => seed({ reset: true }));
    toast("Demo restored");
  };
  const remove = (id: string) => {
    live.forget(id);
    setAnswers(as => as.filter(a => a.clientId !== id));
    setSuggestions(ss => ss.filter(s => s.clientId !== id));
    setClients(cs => cs.filter(c => c.id !== id));
    enqueue(() => deleteClient({ id }));
  };
  const save = (client: Client) => {
    setClients(cs =>
      cs.some(c => c.id === client.id)
        ? cs.map(c => (c.id === client.id ? client : c))
        : [...cs, client],
    );
    enqueue(() => saveClient({ client }));
  };
  return (
    <Context.Provider
      value={{
        live,
        answers,
        answer: a => {
          setAnswers(as => [...as, a]);
          enqueue(() => answerRemote(a));
        },
        activeId,
        setActiveId,
        clients,
        suggestions,
        pin,
        ready,
        saving,
        reset,
        remove,
        save,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useWorkspace() {
  const state = useContext(Context);
  if (!state) throw new Error("WorkspaceProvider required");
  return state;
}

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
import { type Client, createDemoClient } from "./seed";

import { useLiveStore, type LiveSuggestion, type LiveData } from "./liveStore";

export type LibrarySuggestion = LiveSuggestion;

export type IntakeAnswer = { id: string; clientId: string; questionId: string; answer: string; skipped: boolean; createdAt: string };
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
      let attempt = 0;
      for (;;) {
        try {
          await task();
          break;
        } catch {
          if (!alive.current) break;
          toast("Couldn't save. Retrying…");
          await new Promise(resolve =>
            setTimeout(resolve, [1000, 3000, 10000][Math.min(attempt++, 2)]),
          );
        }
      }
      pending.current--;
      if (alive.current) setSaving(pending.current > 0);
    });
  }, []);
  const live = useLiveStore(clients, suggestions, setSuggestions, data => enqueue(() => saveLiveRemote({ ...data, lines: data.lines.map(l => ({...l,matches:l.matches.map(({start,end,kind,ref})=>({start,end,kind,ref}))})), people: data.people.map(({decisionMaker,...p})=>({...p,mentions:p.mentions.map(({lineId,quote,t})=>({lineId,quote,t}))})) })));
  useEffect(() => {
    if (remote && !started.current) {
      started.current = true;
      setSuggestions(remote.suggestions);
      setAnswers(remote.answers);
      live.hydrate({ sessions: remote.sessions.map(({_id,_creationTime,userId,...s}) => s), lines: remote.lines.map(({_id,_creationTime,userId,...l}) => ({...l,matches:l.matches.map(m=>({...m,refs:[{kind:m.kind,ref:m.ref}]}))})), people: remote.people.map(({_id,_creationTime,userId,...person}) => ({...person,decisionMaker:/\\b(CEO|COO|CFO|founder|owner|director|head)\\b/i.test(person.role)})) } as LiveData);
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
        evidence: [], score: 0, pinnedAt: new Date().toISOString(), firstSeenAt: null, ownerPersonId: null, boardOrder: null, draftEdits: {},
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
    setAnswers(as => as.filter(a => a.clientId !== id));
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
        answer: a => { setAnswers(as => [...as, a]); enqueue(() => answerRemote(a)); },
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

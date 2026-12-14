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

type State = {
  clients: Client[];
  ready: boolean;
  saving: boolean;
  reset: () => void;
  remove: (id: string) => void;
  save: (client: Client) => void;
};
const Context = createContext<State | null>(null);
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const remote = useQuery(api.workspace.load);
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
  useEffect(() => {
    if (remote && !started.current) {
      started.current = true;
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
  const reset = () => {
    setClients([createDemoClient()]);
    enqueue(() => seed({ reset: true }));
    toast("Demo restored");
  };
  const remove = (id: string) => {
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
    <Context.Provider value={{ clients, ready, saving, reset, remove, save }}>
      {children}
    </Context.Provider>
  );
}
export function useWorkspace() {
  const state = useContext(Context);
  if (!state) throw new Error("WorkspaceProvider required");
  return state;
}

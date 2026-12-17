// biome-ignore-all lint/suspicious/noExplicitAny: demo backend
// Demo stand-in for convex/react: runs the real handlers in convex/workspace.ts against an
// in-memory database kept in localStorage ("cc-demo-db"), and validates every argument with the
// handler's real validators, like Convex does (extra or missing fields throw).
// Switches (localStorage): cc-demo-latency (ms, default 150), cc-demo-fail-load ("1"), cc-demo-fail-save ("1").
import { getFunctionName } from "convex/server";
import { useEffect, useState, useSyncExternalStore } from "react";
import * as workspace from "../../convex/workspace";

type Doc = Record<string, any> & { _id: string; _creationTime: number };
const KEY = "cc-demo-db";
let db: Record<string, Doc[]> = JSON.parse(localStorage.getItem(KEY) ?? "{}");
let version = 0;
let counter = Date.now();
const listeners = new Set<() => void>();
const latency = () => Number(localStorage.getItem("cc-demo-latency") ?? 150);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
(window as any).__demo = {
  db: () => db,
  calls: [] as { name: string; args: unknown; error?: string }[],
  reset() {
    localStorage.removeItem(KEY);
    db = {};
  },
};
function commit() {
  localStorage.setItem(KEY, JSON.stringify(db));
  version++;
  for (const l of listeners) l();
}
const table = (n: string) => {
  db[n] ??= [];
  return db[n];
};
function makeDb() {
  return {
    query(name: string) {
      const conds: [string, unknown][] = [];
      const run = () => table(name).filter(d => conds.every(([k, v]) => d[k] === v));
      const q: any = {
        withIndex(_index: string, f?: (b: any) => any) {
          const b = {
            eq(k: string, v: unknown) {
              conds.push([k, v]);
              return b;
            },
          };
          f?.(b);
          return q;
        },
        collect: async () => structuredClone(run()),
        unique: async () => {
          const r = run();
          if (r.length > 1) throw new Error(`unique() found ${r.length} rows in ${name}`);
          return r[0] ? structuredClone(r[0]) : null;
        },
        first: async () => structuredClone(run()[0] ?? null),
      };
      return q;
    },
    async insert(name: string, doc: Record<string, unknown>) {
      const _id = `${name}_${counter++}`;
      table(name).push({ ...structuredClone(doc), _id, _creationTime: Date.now() });
      return _id;
    },
    async patch(id: string, patch: Record<string, unknown>) {
      for (const rows of Object.values(db)) {
        const d = rows.find(x => x._id === id);
        if (d) {
          for (const [k, v] of Object.entries(structuredClone(patch))) {
            if (v === undefined) delete d[k];
            else d[k] = v;
          }
          return;
        }
      }
      throw new Error(`patch: ${id} not found`);
    },
    async delete(id: string) {
      for (const k of Object.keys(db)) db[k] = db[k].filter(x => x._id !== id);
    },
    async get(id: string) {
      for (const rows of Object.values(db)) {
        const d = rows.find(x => x._id === id);
        if (d) return structuredClone(d);
      }
      return null;
    },
  };
}

function check(validator: any, value: any, path: string): void {
  const fail = (why: string) => {
    throw new Error(`ArgumentValidationError at ${path}: ${why} (got ${JSON.stringify(value)?.slice(0, 120)})`);
  };
  switch (validator.kind) {
    case "any":
      return;
    case "string":
    case "id":
      if (typeof value !== "string") fail(`expected ${validator.kind}`);
      return;
    case "float64":
    case "int64":
      if (typeof value !== "number") fail("expected number");
      return;
    case "boolean":
      if (typeof value !== "boolean") fail("expected boolean");
      return;
    case "null":
      if (value !== null) fail("expected null");
      return;
    case "literal":
      if (value !== validator.value) fail(`expected ${JSON.stringify(validator.value)}`);
      return;
    case "array":
      if (!Array.isArray(value)) fail("expected array");
      value.forEach((x: unknown, i: number) => check(validator.element, x, `${path}[${i}]`));
      return;
    case "union": {
      const ok = validator.members.some((m: any) => {
        try {
          check(m, value, path);
          return true;
        } catch {
          return false;
        }
      });
      if (!ok) fail("matches no union member");
      return;
    }
    case "object":
      checkFields(validator.fields, value, path);
      return;
    case "record":
      return;
    default:
      fail(`unknown validator kind ${validator.kind}`);
  }
}
function checkFields(fields: Record<string, any>, value: any, path: string) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`ArgumentValidationError at ${path}: expected object`);
  }
  for (const key of Object.keys(value)) {
    if (!(key in fields) && value[key] !== undefined) {
      throw new Error(`ArgumentValidationError at ${path}: extra field "${key}"`);
    }
  }
  for (const [key, v] of Object.entries(fields)) {
    if (value[key] === undefined) {
      if (v.isOptional === "optional") continue;
      throw new Error(`ArgumentValidationError at ${path}: missing field "${key}"`);
    }
    check(v, value[key], `${path}.${key}`);
  }
}

function resolve(ref: any) {
  const name = getFunctionName(ref);
  const [mod, fn] = name.split(":");
  if (mod !== "workspace") throw new Error(`demo backend has no module ${mod}`);
  const def = (workspace as any)[fn];
  if (!def) throw new Error(`demo backend has no function ${name}`);
  return { name, def };
}
async function run(ref: any, args: any) {
  const { name, def } = resolve(ref);
  const record: { name: string; args: unknown; error?: string } = { name, args: structuredClone(args) };
  (window as any).__demo.calls.push(record);
  try {
    if (def.args) checkFields(def.args, args ?? {}, name);
    return await def.handler({ db: makeDb(), userId: "demo-user" }, args ?? {});
  } catch (error) {
    record.error = String(error);
    console.error("[demo backend]", name, error);
    throw error;
  }
}

export function useQuery(ref: any, args: any = {}) {
  const v = useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );
  const [state, setState] = useState<{ value?: unknown; error?: unknown } | undefined>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run on every commit
  useEffect(() => {
    let alive = true;
    (async () => {
      await sleep(latency());
      if (localStorage.getItem("cc-demo-fail-load") === "1") {
        if (alive) setState({ error: new Error("Demo: the workspace query failed") });
        return;
      }
      try {
        const value = await run(ref, args);
        if (alive) setState({ value });
      } catch (error) {
        if (alive) setState({ error });
      }
    })();
    return () => {
      alive = false;
    };
  }, [v]);
  if (state?.error) throw state.error;
  return state?.value;
}

export function useMutation(ref: any) {
  const [fn] = useState(() => async (args: any) => {
    await sleep(latency());
    if (localStorage.getItem("cc-demo-fail-save") === "1") throw new Error("Demo: save failed");
    const result = await run(ref, args);
    commit();
    return result;
  });
  return fn;
}

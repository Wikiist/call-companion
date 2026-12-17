// The demo can run in a sandboxed frame where localStorage can be missing or throw.
// Swap in an in-memory store so the demo still works (it then resets on reload).
try {
  localStorage.setItem("__probe", "1");
  localStorage.removeItem("__probe");
} catch {
  const m = new Map<string, string>();
  const store = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
  Object.defineProperty(window, "localStorage", { value: store, configurable: true });
}

// Serve the voice timings from the bundle, so the hosted demo needs no extra fetch.
import voiceTimings from "../public/audio/demo-call.json";
const realFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.endsWith("audio/demo-call.json")) {
    return Promise.resolve(new Response(JSON.stringify(voiceTimings), { headers: { "content-type": "application/json" } }));
  }
  return realFetch(input, init);
};

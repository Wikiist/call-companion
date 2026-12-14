import { appendFileSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  Browser,
  BrowserContext,
  Frame,
  Locator,
  Page,
  Request,
} from "playwright";
import { ANSI_ESCAPE } from "./test-result";

const MAX_TREE_LINES = 60;
const MAX_TREE_CHARS = 4000;
const MAX_CAPTURES = 10;
const SNAPSHOT_TIMEOUT_MS = 1000;
const NEAR_MAX = 3;
const NEAR_MIN_CHARS = 3;
const NEAR_SIMILARITY = 0.8;
const NEAR_MAX_CHARS = 200;
const MAX_FAILED_CODE_CHARS = 100;
const STACK_FRAME =
  /^\s*at (?:[^\n]*?\()?((?:\/|[A-Za-z]:[\\/])[^\n]*?):(\d+):\d+\)?$/;
const PRELOAD_FILE = fileURLToPath(import.meta.url);
const RUNNER_FILES = new Set([
  PRELOAD_FILE,
  join(dirname(PRELOAD_FILE), "auth.ts"),
]);
const MAX_TEST_IDS = 8;
const LEAF =
  /^getBy(Role|Text|Label|Placeholder|AltText|Title|TestId)\((.*)\)$/s;
const TREE_NODE =
  /^[ \t]*- ([a-z]+)(?: "((?:[^"\\]|\\.)*)")?(?: \[[^\]]*\])*(?::\s*(.*))?$/;
const TEST_IDS =
  'Array.from(new Set(Array.from(document.querySelectorAll("[data-testid]"), e => e.getAttribute("data-testid") ?? "")))';
const SELECTOR_ERROR =
  /Timeout \d+ms exceeded|strict mode violation|element\(s\) not found|waiting for (locator|getBy|selector)/i;
const CHECKBOX_STUCK = /Clicking the checkbox did not change its state/;
const ACTION_FAILED =
  /^(?:\w+\.)?(\w+): (?:Timeout \d+ms exceeded|Clicking the checkbox did not change its state)/;
const VISIBLE_FAILED = /^expect\(locator\) to be visible failed/;
const ACTION_DONE = /^[ \t]*- \w+ action done$/m;
const WAITING_TO_GO = /waiting for [^\n]* to be (?:detached|hidden)\b/;
const BLOCKERS: [RegExp, (match: RegExpExecArray) => string][] = [
  [
    /^[ \t]*- (<\w[^>\n]*>)[^\n]*? (?:from (<\w[^>\n]*>)[^\n]*? subtree )?intercepts pointer events$/gm,
    match => `Covered by ${shortTag(match[2] ?? match[1])}`,
  ],
  [/^[ \t]*- element is not enabled$/gm, () => "Disabled"],
  [/^[ \t]*- element is not editable$/gm, () => "Read-only"],
  [/^[ \t]*- element is not visible$/gm, () => "Hidden"],
  [
    /^[ \t]*- element is not stable$/gm,
    () => "Still moving (animation or transition)",
  ],
  [
    /^[ \t]*- element is outside of the viewport$/gm,
    () => "Outside the viewport",
  ],
];
const MAX_TAG_CLASSES = 3;
const MAX_VISIBLE_CHECKS = 5;

const ACTIONS = [
  "check",
  "clear",
  "click",
  "dblclick",
  "dragTo",
  "fill",
  "focus",
  "getAttribute",
  "hover",
  "innerHTML",
  "innerText",
  "inputValue",
  "isChecked",
  "press",
  "pressSequentially",
  "scrollIntoViewIfNeeded",
  "selectOption",
  "selectText",
  "setChecked",
  "setInputFiles",
  "tap",
  "textContent",
  "type",
  "uncheck",
  "waitFor",
  "waitForSelector",
];

type AnyFn = (...args: unknown[]) => Promise<unknown>;

export interface Leaf {
  by: string;
  value: string;
  role?: string;
  exact: boolean;
}

export type Candidate =
  | { role: string; name: string; exact: boolean }
  | { text: string; exact: boolean }
  | { testId: string };

interface TreeEntry {
  role: string;
  name?: string;
  text?: string;
}

let captures = 0;
let lastReport: string | undefined;
let installed = false;
let listening = false;
let crashed = false;
let exitingFrom: unknown;
const captured = new Set<string>();
const DEPLOYED_HOST = /(^|\.)viktor\.space$/i;
const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/i;
const SIGN_IN_PATH = /^\/(login|signin|sign-in|signup|sign-up)(\/|$)/i;
const EDGE_ACCESS_MINT = /\/api\/viktor-spaces\/edge-access-token$/;
const READ_ONLY_METHOD = /^(GET|HEAD|OPTIONS)$/i;
const OWN_BACKEND_ENV = [
  "VITE_CONVEX_URL",
  "VITE_LIVEBASE_URL",
  "VITE_CONVEX_SITE_URL",
  "CONVEX_SITE_URL",
];
const runnerOrigin = (() => {
  try {
    return process.env.APP_URL
      ? new URL(process.env.APP_URL).origin
      : undefined;
  } catch {
    return undefined;
  }
})();
let deployedVisit: { first: URL; last: URL; refused?: boolean } | undefined;
const navigationWatched = new WeakSet<Page>();
const requestsWatched = new WeakSet<BrowserContext>();

function blockRerunAfterLeavingPreview(url: URL): void {
  if (!/^https?:$/.test(url.protocol) || LOOPBACK_HOST.test(url.hostname))
    return;
  const log = process.env.VIKTOR_TEST_DEPLOYED_LOG;
  if (!log) return;
  try {
    appendFileSync(log, `${url.origin}\n`);
  } catch {}
}

export function noteDeployedVisit(url: string): void {
  let next: URL;
  try {
    next = new URL(url);
  } catch {
    return;
  }
  if (!runnerOrigin) return;
  if (next.origin === runnerOrigin) {
    deployedVisit = undefined;
    return;
  }
  blockRerunAfterLeavingPreview(next);
  if (deployedVisit) {
    deployedVisit.last = next;
    deployedVisit.refused = false;
  } else if (DEPLOYED_HOST.test(next.hostname)) {
    deployedVisit = { first: next, last: next };
    watchCrash();
  }
}

function ownBackendBases(): URL[] {
  return OWN_BACKEND_ENV.flatMap(name => {
    try {
      const base = new URL(process.env[name] ?? "");
      return base.hostname.endsWith(".convex.cloud")
        ? [base, new URL(base.href.replace(".convex.cloud", ".convex.site"))]
        : [base];
    } catch {
      return [];
    }
  });
}

function isOwnBackend(url: URL): boolean {
  return ownBackendBases().some(base => {
    const path = base.pathname.replace(/\/$/, "");
    return (
      url.origin === base.origin &&
      (url.pathname === path || url.pathname.startsWith(`${path}/`))
    );
  });
}

export function noteBrowserRequest(request: {
  url: string;
  method: string;
  navigation: boolean;
  mainFrame: boolean;
}): void {
  if (request.navigation && request.mainFrame) {
    noteDeployedVisit(request.url);
    return;
  }
  if (!request.navigation && READ_ONLY_METHOD.test(request.method)) return;
  let target: URL;
  try {
    target = new URL(request.url.replace(/^ws(s?):/i, "http$1:"));
  } catch {
    return;
  }
  if (target.origin === runnerOrigin || isOwnBackend(target)) return;
  blockRerunAfterLeavingPreview(target);
}

export function noteEdgeAccessRefused(url: string): void {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return;
  }
  if (!runnerOrigin || target.origin === runnerOrigin) return;
  if (deployedVisit?.first.origin === target.origin) {
    deployedVisit.last = target;
    deployedVisit.refused = true;
  } else {
    deployedVisit = { first: target, last: target, refused: true };
  }
  blockRerunAfterLeavingPreview(target);
  watchCrash();
}

export function deployedVisitNote(): string | undefined {
  if (!deployedVisit) return undefined;
  const { first, last, refused } = deployedVisit;
  const page = (url: URL) => `${url.origin}${url.pathname}`;
  const ended =
    page(last) === page(first) ? "" : `; the page ended on ${page(last)}`;
  const signIn = refused
    ? ", which refused this test browser at its access gate"
    : SIGN_IN_PATH.test(last.pathname)
      ? ", where this test browser is not signed in"
      : "";
  return `🌐 The test left this build (${runnerOrigin}) for ${page(first)}, the deployed app with the last deploy's code and data${ended}${signIn}. Test this build with helper.goto("${first.pathname}").`;
}

function edgeMintTarget(
  input: Parameters<typeof fetch>[0],
  init: Parameters<typeof fetch>[1],
): string | undefined {
  try {
    if (typeof init?.body !== "string") return undefined;
    const href = String(input instanceof Request ? input.url : input);
    if (!EDGE_ACCESS_MINT.test(new URL(href).pathname)) return undefined;
    const { url } = JSON.parse(init.body) as { url?: unknown };
    return typeof url === "string" ? url : undefined;
  } catch {
    return undefined;
  }
}

function watchEdgeAccess(): void {
  const original = globalThis.fetch;
  const observed = async (
    input: Parameters<typeof fetch>[0],
    init?: Parameters<typeof fetch>[1],
  ): Promise<Response> => {
    const target = edgeMintTarget(input, init);
    const response = await original(input, init);
    if (target && response.ok) {
      try {
        const body = (await response.clone().json()) as { success?: unknown };
        if (body?.success === false) noteEdgeAccessRefused(target);
      } catch {}
    }
    return response;
  };
  globalThis.fetch = Object.assign(observed, original);
}

export function capTree(tree: string): string {
  const rows = tree.split("\n").filter(line => !/^[ \t]*- \/url:/.test(line));
  const indent = (line: string) => line.length - line.trimStart().length;
  const lines = rows.map((line, i) => {
    const next = rows[i + 1];
    return line.endsWith(":") && (!next || indent(next) <= indent(line))
      ? line.slice(0, -1)
      : line;
  });
  const full = lines.join("\n");
  const kept = lines
    .slice(0, MAX_TREE_LINES)
    .join("\n")
    .slice(0, MAX_TREE_CHARS);
  if (kept === full) return full;
  const keptLines = kept.split("\n");
  const partial = keptLines.at(-1) !== lines[keptLines.length - 1] ? 1 : 0;
  const cut = lines.length - keptLines.length + partial;
  return `${kept}\n... (${cut} more lines cut)`;
}

function readQuoted(text: string): [string, string] | undefined {
  const quote = text[0];
  if (quote !== "'" && quote !== '"') return undefined;
  let out = "";
  for (let i = 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\") {
      out += text[++i] ?? "";
    } else if (ch === quote) {
      return [out, text.slice(i + 1)];
    } else {
      out += ch;
    }
  }
  return undefined;
}

export function parseLeaf(text: string): Leaf | undefined {
  const match = LEAF.exec(text.trim());
  if (!match) return undefined;
  const [, by, args] = match;
  const first = readQuoted(args);
  if (!first) return undefined;
  let [value, rest] = first;
  let role: string | undefined;
  if (by === "Role") {
    role = value;
    const name = /^,\s*\{\s*name:\s*/.exec(rest);
    const quoted = name ? readQuoted(rest.slice(name[0].length)) : undefined;
    if (!quoted) return undefined;
    [value, rest] = quoted;
  }
  return { by, value, role, exact: /exact:\s*true/.test(rest) };
}

function unquote(text: string): string {
  try {
    if (text.startsWith('"')) return JSON.parse(text);
  } catch {}
  if (text.startsWith("'") && text.endsWith("'")) {
    return text.slice(1, -1).replace(/''/g, "'");
  }
  return text;
}

function treeEntries(tree: string): TreeEntry[] {
  const entries: TreeEntry[] = [];
  for (const raw of tree.split("\n")) {
    const line = raw.replace(
      /^(\s*- )'(.*)'(:?)$/,
      (_, head: string, body: string, tail: string) =>
        `${head}${body.replace(/''/g, "'")}${tail}`,
    );
    const match = TREE_NODE.exec(line);
    if (!match) continue;
    const [, role, name, text] = match;
    entries.push({
      role,
      name: name === undefined ? undefined : unquote(`"${name}"`),
      text: text?.trim() ? unquote(text.trim()) : undefined,
    });
  }
  return entries;
}

function normal(text: string): string {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

function similarity(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return 1 - previous[b.length] / Math.max(a.length, b.length, 1);
}

function closeness(found: string, wanted: string): number | undefined {
  const f = normal(found);
  const w = normal(wanted);
  if (!f || !w || f.length > NEAR_MAX_CHARS) return undefined;
  if (f === w) return 0;
  if (w.length >= NEAR_MIN_CHARS && f.includes(w)) return 1;
  if (f.length >= NEAR_MIN_CHARS && w.includes(f)) return 2;
  if (similarity(f, w) >= NEAR_SIMILARITY) return 3;
  return undefined;
}

export function nearCandidates(
  leaf: Leaf,
  tree: string,
  testIds: string[] = [],
): Candidate[] {
  const found: { rank: number; order: number; candidate: Candidate }[] = [];
  const add = (rank: number | undefined, candidate: Candidate) => {
    if (rank !== undefined) {
      found.push({ rank, order: found.length, candidate });
    }
  };
  if (leaf.by === "TestId") {
    for (const id of testIds) add(closeness(id, leaf.value), { testId: id });
  } else {
    for (const entry of treeEntries(tree)) {
      if (entry.name) {
        const rank = closeness(entry.name, leaf.value);
        add(
          rank,
          rank === 1
            ? { role: entry.role, name: leaf.value, exact: false }
            : { role: entry.role, name: entry.name, exact: true },
        );
      }
      if (entry.text && leaf.by !== "Label" && leaf.by !== "Placeholder") {
        const rank = closeness(entry.text, leaf.value);
        add(
          rank === undefined ? undefined : rank + 0.5,
          rank === 1
            ? { text: leaf.value, exact: false }
            : { text: entry.text, exact: true },
        );
      }
    }
  }
  const same = (candidate: Candidate) =>
    ("role" in candidate &&
      leaf.by === "Role" &&
      candidate.role === leaf.role &&
      normal(candidate.name) === normal(leaf.value) &&
      !(leaf.exact && !candidate.exact)) ||
    ("text" in candidate &&
      leaf.by === "Text" &&
      normal(candidate.text) === normal(leaf.value) &&
      !(leaf.exact && !candidate.exact)) ||
    ("testId" in candidate && candidate.testId === leaf.value);
  const seen = new Set<string>();
  const kept = found
    .filter(item => !same(item.candidate))
    .sort((a, b) => a.rank - b.rank || a.order - b.order);
  const tier = Math.floor(kept[0]?.rank ?? 0);
  return kept
    .filter(item => Math.floor(item.rank) === tier)
    .map(item => item.candidate)
    .filter(candidate => {
      const key = JSON.stringify(candidate);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function shortTag(html: string): string {
  const tag = /^<([\w-]+)/.exec(html)?.[1] ?? "element";
  const id = /\sid="([^"]*)"/.exec(html)?.[1];
  const classes = (/\sclass="([^"]*)"/.exec(html)?.[1] ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_TAG_CLASSES)
    .join(" ");
  return `<${tag}${id ? ` id="${id}"` : ""}${classes ? ` class="${classes}"` : ""}>`;
}

export function blockedCause(message: string): string | undefined {
  const plain = message.replace(ANSI_ESCAPE, "");
  if (ACTION_DONE.test(plain)) return undefined;
  let found: { at: number; text: string } | undefined;
  for (const [pattern, describe] of BLOCKERS) {
    for (const match of plain.matchAll(pattern)) {
      if (!found || match.index >= found.at) {
        found = { at: match.index, text: describe(match) };
      }
    }
  }
  return found?.text;
}

function whyHidden(el: Element): [string, string?] {
  const opening = (e: Element) => (e.cloneNode(false) as Element).outerHTML;
  const up = (e: Element) => {
    const root = e.getRootNode();
    return e.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  };
  if (getComputedStyle(el).visibility === "hidden") {
    return ["has visibility: hidden"];
  }
  for (let e: Element | null = el; e; e = up(e)) {
    if (getComputedStyle(e).display === "none") {
      return e === el
        ? ["has display: none"]
        : ["has display: none", opening(e)];
    }
    if (
      e !== el &&
      e instanceof HTMLDetailsElement &&
      !e.open &&
      !e.querySelector(":scope > summary")?.contains(el)
    ) {
      return ["is closed", opening(e)];
    }
  }
  const box = el.getBoundingClientRect();
  return [box.width && box.height ? "" : "has zero size"];
}

async function hiddenCause(
  target: Locator,
  count: number,
): Promise<string | undefined> {
  if (count > MAX_VISIBLE_CHECKS) return undefined;
  const visible = await Promise.all(
    Array.from({ length: count }, (_, i) => target.nth(i).isVisible()),
  );
  if (visible.some(Boolean)) return undefined;
  const [why, around] = await target
    .first()
    .evaluate(whyHidden, undefined, { timeout: SNAPSHOT_TIMEOUT_MS });
  if (!why) return "Hidden";
  return `Hidden (${around ? `${shortTag(around)} around it` : "it"} ${why})`;
}

async function foundHint(
  target: Locator,
  reason: string,
  uncheck: boolean,
): Promise<string | undefined> {
  const action = ACTION_FAILED.exec(reason)?.[1];
  if (!action && !VISIBLE_FAILED.test(reason)) return undefined;
  if (action === "dragTo") return undefined;
  if (action?.startsWith("waitFor") && WAITING_TO_GO.test(reason)) {
    return undefined;
  }
  const count = await target.count();
  if (count === 0) return undefined;
  const where = `page.${String(target)}`;
  if (action && CHECKBOX_STUCK.test(reason)) {
    const want = uncheck ? "not.toBeChecked" : "toBeChecked";
    return `Checkbox did not flip at once on ${action}() (set after a server reply?): use click(), then expect(checkbox).${want}(); checkbox = ${where}`;
  }
  let cause = action ? blockedCause(reason) : undefined;
  if (!action || cause === "Hidden") {
    cause = (await hiddenCause(target, count)) ?? cause;
  }
  if (!cause) return undefined;
  if (action) {
    return `${cause}: ${action}() timed out on ${where}, which is on this page`;
  }
  return `${cause}: ${where} ${count > 1 ? `finds ${count} on this page, none visible` : "is on this page"}`;
}

function candidateLocator(page: Page, candidate: Candidate): Locator {
  if ("testId" in candidate) return page.getByTestId(candidate.testId);
  if ("text" in candidate) {
    return page.getByText(candidate.text, { exact: candidate.exact });
  }
  return page.getByRole(candidate.role as Parameters<Page["getByRole"]>[0], {
    name: candidate.name,
    exact: candidate.exact,
  });
}

async function nearHint(
  page: Page,
  target: Locator,
  tree: string,
): Promise<string | undefined> {
  const selector = (target as unknown as { _selector?: unknown })._selector;
  if (typeof selector !== "string") return undefined;
  const parts = selector.split(" >> ");
  let broken = -1;
  for (let i = 0; i < parts.length && broken < 0; i++) {
    const count = await page
      .locator(parts.slice(0, i + 1).join(" >> "))
      .count();
    if (count === 0) broken = i;
  }
  if (broken < 0) return undefined;
  const step = page.locator(parts[broken]);
  const leaf = parseLeaf(String(step));
  if (!leaf) return undefined;
  if (broken > 0) {
    const alone = await step.count();
    if (alone > 0) {
      const scope = String(page.locator(parts.slice(0, broken).join(" >> ")));
      return `page.${String(step)} finds ${alone} on this page, but none inside ${scope}`;
    }
  }
  const testIds =
    leaf.by === "TestId"
      ? ((await page.evaluate(TEST_IDS)) as string[]).filter(Boolean)
      : [];
  const shown: string[] = [];
  for (const candidate of nearCandidates(leaf, tree, testIds)) {
    const locator = candidateLocator(page, candidate);
    const count = await locator.count();
    if (count > 0) {
      shown.push(
        `page.${String(locator)}${count > 1 ? ` (${count} matches)` : ""}`,
      );
    }
    if (shown.length === NEAR_MAX) break;
  }
  if (shown.length) {
    return `Nothing matches as written; on this page: ${shown.join(" or ")}`;
  }
  if (testIds.length) {
    const more =
      testIds.length > MAX_TEST_IDS
        ? ` and ${testIds.length - MAX_TEST_IDS} more`
        : "";
    return `No test id '${leaf.value}' on this page; it has ${testIds
      .slice(0, MAX_TEST_IDS)
      .map(id => `'${id}'`)
      .join(", ")}${more}`;
  }
  return undefined;
}

export function isSelectorFailure(message: string): boolean {
  return SELECTOR_ERROR.test(message);
}

export function pendingReport(): string | undefined {
  return lastReport;
}

// critical: prepended, so a test's own once-handlers are still registered here
function onUnhandledRejection(reason: unknown): void {
  const owned = process.listenerCount("unhandledRejection") > 1;
  process.off("unhandledRejection", onUnhandledRejection);
  if (owned) return;
  crashed = true;
  void Promise.reject(reason);
}

async function captureFailure(
  page: () => Page,
  selector: string,
  locator: () => Locator,
  reason: string,
  uncheck = false,
): Promise<void> {
  try {
    const target = page();
    const url = target.url();
    const key = `${selector}@${url}`;
    if (captures >= MAX_CAPTURES || target.isClosed() || captured.has(key)) {
      return;
    }
    const tree = await target
      .locator("body")
      .ariaSnapshot({ timeout: SNAPSHOT_TIMEOUT_MS });
    captured.add(key);
    captures++;
    let hint: string | undefined;
    try {
      hint = await nearHint(target, locator(), tree);
    } catch {}
    if (!hint) {
      try {
        hint = await foundHint(locator(), reason, uncheck);
      } catch {}
    }
    lastReport = [
      `🔎 Selector failed: ${selector}`,
      `   ${reason.split("\n")[0]}`,
      `   Accessibility tree of ${url} at the failure (roles and names; match one with page.getByRole(role, { name })):`,
      ...capTree(tree.trim() || "(empty page)")
        .split("\n")
        .map(line => `   ${line}`),
      ...(hint ? [`💡 ${hint}`] : []),
    ].join("\n");
    watchCrash();
  } catch {}
}

export function failedAt(
  stack: string,
  skip: ReadonlySet<string> = RUNNER_FILES,
): { file: string; line: number } | undefined {
  for (const text of stack.split("\n")) {
    const frame = STACK_FRAME.exec(text);
    if (!frame) continue;
    const file = frame[1] as string;
    if (skip.has(file) || /[\\/]node_modules[\\/]/.test(file)) continue;
    return { file, line: Number(frame[2]) };
  }
  return undefined;
}

export function failedAtLine(
  error: unknown,
  root = process.cwd(),
  skip: ReadonlySet<string> = RUNNER_FILES,
): string | undefined {
  const stack = error instanceof Error ? error.stack : undefined;
  const at = stack ? failedAt(stack, skip) : undefined;
  if (!at) return undefined;
  const shown = relative(root, at.file);
  const where = `${shown.startsWith("..") || isAbsolute(shown) ? at.file : shown}:${at.line}`;
  let code = "";
  try {
    code = (readFileSync(at.file, "utf8").split("\n")[at.line - 1] ?? "")
      .replace(/\s+/g, " ")
      .trim();
  } catch {}
  if (code.length > MAX_FAILED_CODE_CHARS) {
    code = `${code.slice(0, MAX_FAILED_CODE_CHARS - 3)}...`;
  }
  return `📍 Failed at ${where}${code ? `: ${code}` : ""}`;
}

function watchExitingHandlers(): void {
  const original = Promise.prototype.catch;
  Promise.prototype.catch = function <T>(
    this: Promise<T>,
    onRejected?: ((reason: unknown) => unknown) | null,
  ) {
    if (typeof onRejected !== "function") {
      return original.call(this, onRejected);
    }
    return original.call(this, function (this: unknown, reason: unknown) {
      const outer = exitingFrom;
      exitingFrom = reason;
      try {
        return onRejected.call(this, reason);
      } finally {
        exitingFrom = outer;
      }
    });
  };
}

function watchCrash(): void {
  if (listening) return;
  listening = true;
  process.prependListener("unhandledRejection", onUnhandledRejection);
}

function wrapActions(
  proto: Record<string, unknown>,
  describe: (
    self: unknown,
    args: unknown[],
  ) => [() => Page, string, () => Locator],
): void {
  for (const name of ACTIONS) {
    const original = proto[name];
    if (typeof original !== "function") continue;
    proto[name] = async function (this: unknown, ...args: unknown[]) {
      try {
        return await (original as AnyFn).apply(this, args);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (isSelectorFailure(message) || CHECKBOX_STUCK.test(message)) {
          await captureFailure(
            ...describe(this, args),
            message,
            name === "uncheck" ||
              (name === "setChecked" && args.includes(false)),
          );
        }
        throw error;
      }
    };
  }
}

function noteRequest(
  request: Request,
  isMain: (frame: Frame) => boolean,
): void {
  try {
    const navigation = request.isNavigationRequest();
    noteBrowserRequest({
      url: request.url(),
      method: request.method(),
      navigation,
      mainFrame: navigation && inMainFrame(request, isMain),
    });
  } catch {}
}

function inMainFrame(
  request: Request,
  isMain: (frame: Frame) => boolean,
): boolean {
  try {
    return isMain(request.frame());
  } catch {
    return false;
  }
}

function watchNavigation(page: Page): void {
  if (typeof page.on !== "function" || navigationWatched.has(page)) return;
  navigationWatched.add(page);
  page.on("framenavigated", frame => {
    if (frame === page.mainFrame()) noteDeployedVisit(frame.url());
  });
  let context: BrowserContext | undefined;
  try {
    context = page.context();
  } catch {}
  if (context && typeof context.on === "function") {
    if (!requestsWatched.has(context)) {
      requestsWatched.add(context);
      context.on("request", request =>
        noteRequest(request, frame => frame.parentFrame() === null),
      );
    }
  } else {
    page.on("request", request =>
      noteRequest(request, frame => frame === page.mainFrame()),
    );
  }
  page.on("popup", watchPage);
  page.on("websocket", socket => {
    noteBrowserRequest({
      url: socket.url(),
      method: "CONNECT",
      navigation: false,
      mainFrame: false,
    });
  });
}

export function watchPage(page: Page): void {
  watchNavigation(page);
  if (installed) return;
  installed = true;
  const locatorProto = Object.getPrototypeOf(page.locator("body")) as Record<
    string,
    unknown
  >;
  wrapActions(locatorProto, self => [
    () => (self as Locator).page(),
    String(self),
    () => self as Locator,
  ]);
  wrapActions(Object.getPrototypeOf(page), (self, args) => [
    () => self as Page,
    String(args[0]),
    () => (self as Page).locator(String(args[0])),
  ]);
  const expectFn = locatorProto._expect;
  if (typeof expectFn !== "function") return;
  locatorProto._expect = async function (this: Locator, ...args: unknown[]) {
    const [expression, options] = args as [
      string,
      { isNot?: boolean } | undefined,
    ];
    const result = (await (expectFn as AnyFn).apply(this, args)) as
      | { matches?: boolean }
      | undefined;
    if (result && result.matches === !!options?.isNot) {
      await captureFailure(
        () => this.page(),
        String(this),
        () => this,
        `expect(locator) ${expression.replace(/^to\./, "to ").replace(/\./g, " ")} failed`,
      );
    }
    return result;
  };
}

function watchContext(context: BrowserContext): BrowserContext {
  context.on("page", watchPage);
  for (const page of context.pages()) watchPage(page);
  return context;
}

function watchBrowser(browser: Browser): Browser {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...args: Parameters<Browser["newContext"]>) =>
    watchContext(await newContext(...args));
  const newPage = browser.newPage.bind(browser);
  browser.newPage = async (...args: Parameters<Browser["newPage"]>) => {
    const page = await newPage(...args);
    watchPage(page);
    return page;
  };
  return browser;
}

process.on("exit", code => {
  if ((code !== 0 || crashed) && lastReport) {
    process.stderr.write(`${lastReport}\n`);
  }
  const note = code !== 0 || crashed ? deployedVisitNote() : undefined;
  if (note) process.stderr.write(`${note}\n`);
  const where = code !== 0 ? failedAtLine(exitingFrom) : undefined;
  if (where) process.stderr.write(`${where}\n`);
});

watchEdgeAccess();
watchExitingHandlers();

try {
  const { chromium } = await import("playwright");
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async (...args: Parameters<typeof chromium.launch>) =>
    watchBrowser(await launch(...args));
  const launchPersistentContext =
    chromium.launchPersistentContext.bind(chromium);
  chromium.launchPersistentContext = async (
    ...args: Parameters<typeof chromium.launchPersistentContext>
  ) => watchContext(await launchPersistentContext(...args));
} catch {}

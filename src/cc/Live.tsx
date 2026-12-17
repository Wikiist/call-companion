import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  FileText,
  Mic,
  Pause,
  Pin,
  Play,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import type { RankedSuggestion, TranscriptMatch } from "../engine/types";
import { useClientView } from "./clientView";
import {
  Avatar,
  Button,
  IconButton,
  Menu,
  MenuItem,
  Overlay,
  ScoreDots,
  Segmented,
  Tip,
} from "./kit";
import { UseCaseDrawer } from "./LibraryKit";
import {
  isOnBoard,
  isPanelPinned,
  type LiveLine,
  type LiveSuggestion,
  type Session,
} from "./liveStore";
import { type Client, demoCall, stages, useCases, vocab } from "./seed";
import { useWorkspace } from "./store";
import { parseTranscript, transcriptSources } from "./transcriptSources";
import { useCallVoices } from "./voices";
import "./live.css";

export const clock = (n: number) =>
  `${Math.floor(n / 60)}:${Math.floor(n % 60)
    .toString()
    .padStart(2, "0")}`;
const caseById = (id: string) => useCases.find(u => u.id === id);
const matchLabel = (kind: string, ref: string) => {
  if (kind === "trigger") return `Points to → ${caseById(ref)?.title ?? ref}`;
  const group =
    kind === "tool" ? vocab.tools : kind === "pain" ? vocab.pains : vocab.teams;
  return `${kind[0].toUpperCase()}${kind.slice(1)}: ${group.find(t => t.id === ref)?.label ?? ref}`;
};

function Highlight({
  text,
  matches,
}: {
  text: string;
  matches: TranscriptMatch[];
}) {
  let at = 0;
  const parts: ReactNode[] = [];
  for (const m of matches) {
    parts.push(text.slice(at, m.start));
    const label = (m.refs ?? [m])
      .map(r => matchLabel(r.kind, r.ref))
      .join(" · ");
    parts.push(
      <Tip key={`${m.start}-${m.end}`} label={label}>
        <mark className={m.kind === "team" ? "team" : ""}>
          {text.slice(m.start, m.end)}
        </mark>
      </Tip>,
    );
    at = m.end;
  }
  parts.push(text.slice(at));
  return <>{parts}</>;
}

export function Live() {
  const [search, setSearch] = useSearchParams();
  const { clientId } = useParams();
  const { clients, live, suggestions, pin, save } = useWorkspace();
  // While the screen is shared: no stances, stage guesses or people analysis on screen.
  const sharing = useClientView();
  const navigate = useNavigate();
  const client = clients.find(c => c.id === clientId);
  const sessions = live.sessions.filter(s => s.clientId === clientId);
  const latest = sessions.at(-1);
  const viewing = sessions.find(s => s.id === search.get("session"));
  const session = viewing ?? latest;
  const past = !!session && session.id !== latest?.id;
  const lines = live.lines.filter(l => l.sessionId === session?.id);
  // Lines already there when this view opens appear at once; only new lines slide in.
  const shown = useRef<{ session?: string; ids: Set<string> } | null>(null);
  if (shown.current?.session !== session?.id)
    shown.current = {
      session: session?.id,
      ids: new Set(lines.map(l => l.id)),
    };
  const engine = session ? live.engine(session) : null;
  const panel = engine?.panel();
  const voices = useCallVoices(session, past);
  const replaySpeed = () => (voices.available && voices.on ? 1 : 4);
  const [auto, setAuto] = useState(true),
    [newLines, setNewLines] = useState(false),
    [flash, setFlash] = useState("");
  const [drawer, setDrawer] = useState<string | null>(null),
    [confirmNew, setConfirmNew] = useState(false),
    [importOpen, setImportOpen] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const interim =
    session && live.micSessionId === session.id ? live.interim : "";

  // biome-ignore lint/correctness/useExhaustiveDependencies: interim captions also scroll the transcript
  useLayoutEffect(() => {
    if (auto) bottom.current?.scrollIntoView({ block: "end" });
    else if (lines.length) setNewLines(true);
  }, [lines.length, auto, interim]);
  const jump = (id: string) => {
    setAuto(false);
    setFlash(id);
    document.getElementById(`line-${id}`)?.scrollIntoView({
      block: "center",
      behavior: reduce ? "instant" : "smooth",
    });
    setTimeout(() => setFlash(""), 900);
  };
  const lineParam = search.get("line");
  // biome-ignore lint/correctness/useExhaustiveDependencies: jump once the line is on screen
  useEffect(() => {
    if (!lineParam || !lines.some(l => l.id === lineParam)) return;
    const timer = setTimeout(() => jump(lineParam), 100);
    return () => clearTimeout(timer);
  }, [lineParam, session?.id, lines.length]);

  const work = () => {
    if (!session || past) return;
    live.propose(session);
    navigate(`/clients/${clientId}/board`);
  };
  const startReplay = () => {
    if (!client) return;
    if (latest) setConfirmNew(true);
    else live.start(client.id, replaySpeed());
  };
  const toggle = () => {
    if (!session || past) return;
    if (session.state === "stopped") startReplay();
    else if (session.source === "replay")
      live.update(session, {
        state: session.state === "running" ? "paused" : "running",
      });
  };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : document.body;
      if (
        target.closest(
          "input,textarea,select,[contenteditable=true],[role=dialog],[role=menu]",
        ) ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      )
        return;
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === " ") {
        // A focused button answers Space itself.
        if (target.closest("button,a,[role=radio]")) return;
        e.preventDefault();
        if (!session) startReplay();
        else toggle();
      }
      if (!session || past) return;
      if (
        session.source === "replay" &&
        session.state !== "stopped" &&
        ["1", "2", "4"].includes(e.key)
      ) {
        live.update(session, { speed: Number(e.key) as 1 | 2 | 4 });
      }
      if (e.key === "p") {
        const next = panel?.cards.find(c => {
          const row = rowFor(c.useCaseId);
          return !row || !isPanelPinned(row);
        });
        if (next) live.select(session, next.useCaseId, "pinned");
      }
      if (e.key === "w" && panel?.cards.length) work();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  // The profile fills itself from the call: tools, teams and pains that were heard, and the stage
  // when none is set yet. Only what is missing is added; nothing the consultant chose is replaced.
  const heard = engine?.heard();
  const hint = engine?.stageHint() ?? null;
  const heardKey = heard
    ? `${heard.tools}|${heard.teams}|${heard.pains}|${hint?.stageId ?? ""}`
    : "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when something new was heard
  useEffect(() => {
    if (!client || !heard || past) return;
    const tools = [...new Set([...client.tools, ...heard.tools])];
    const teams = [...new Set([...client.teams, ...heard.teams])];
    const pains = [...new Set([...client.pains, ...heard.pains])].slice(0, 5);
    const stage =
      client.stageId === null && hint
        ? { stageId: hint.stageId, stageConfirmed: false }
        : null;
    if (
      tools.length === client.tools.length &&
      teams.length === client.teams.length &&
      pains.length === client.pains.length &&
      !stage
    )
      return;
    save({
      ...client,
      tools,
      teams,
      pains,
      ...stage,
      updatedAt: new Date().toISOString(),
    });
  }, [heardKey, past]);

  if (!client) {
    return (
      <div className="cc-card cc-empty">
        <h2>Client not found</h2>
        <p>Pick a client to start a call.</p>
        <Button variant="primary" onClick={() => navigate("/clients")}>
          Choose a client
        </Button>
      </div>
    );
  }
  function rowFor(useCaseId: string): LiveSuggestion | undefined {
    return (
      suggestions.find(
        s =>
          s.clientId === clientId &&
          s.useCaseId === useCaseId &&
          s.sessionId === session?.id,
      ) ??
      suggestions.find(
        s =>
          s.clientId === clientId &&
          s.useCaseId === useCaseId &&
          (s.status === "pinned" || isOnBoard(s)),
      )
    );
  }
  const dismissedHere = (useCaseId: string) =>
    suggestions.some(
      s =>
        s.sessionId === session?.id &&
        s.useCaseId === useCaseId &&
        s.status === "dismissed",
    );
  const fitCount = engine
    ? engine.ranking().filter(r => !dismissedHere(r.useCaseId)).length
    : 0;
  const people = live.people.filter(p => p.clientId === clientId);

  return (
    <div className="live-screen">
      <LiveHeader
        client={client}
        session={session}
        past={past}
        hasCards={!!panel?.cards.length}
        voices={voices}
        onReplay={startReplay}
        onToggle={toggle}
        onWork={work}
        onBack={() => setSearch({})}
        onImport={() => setImportOpen(true)}
      />
      {sessions.length > 1 && (
        <div className="call-history">
          <Menu
            label={`All calls with ${client.name} (${sessions.length})`}
            ariaLabel="Open an earlier call"
          >
            {[...sessions].reverse().map((s, i) => (
              <MenuItem
                key={s.id}
                onSelect={() => setSearch(i === 0 ? {} : { session: s.id })}
              >
                <span>
                  {new Date(s.startedAt).toLocaleString("en-GB", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                <span className="small muted">
                  {s.source === "replay"
                    ? "Demo replay"
                    : s.demoCallId === "import"
                      ? "Imported transcript"
                      : "Microphone"}{" "}
                  · {live.lines.filter(l => l.sessionId === s.id).length} lines
                  {i === 0 ? " · latest" : ""}
                  {s.id === session?.id ? " · open" : ""}
                </span>
              </MenuItem>
            ))}
          </Menu>
        </div>
      )}
      <output hidden data-testid="replay-timings">
        {JSON.stringify(live.timing.current)}
      </output>
      <div className="live-panels">
        <section
          className="live-panel transcript-panel"
          aria-label="Transcript"
        >
          <header className="live-panel-heading">
            <h2>Transcript</h2>
          </header>
          <div
            className="transcript-scroll"
            onWheel={e => {
              const el = e.currentTarget;
              if (e.deltaY < 0) setAuto(false);
              // Scrolling back down to the newest line turns auto-scroll on again.
              else if (
                !auto &&
                el.scrollHeight - el.scrollTop - el.clientHeight < 24
              ) {
                setAuto(true);
                setNewLines(false);
              }
            }}
            onScroll={e => {
              const el = e.currentTarget;
              if (
                el.scrollHeight - el.scrollTop - el.clientHeight > 80 &&
                el.matches(":hover")
              )
                setAuto(false);
            }}
          >
            {!lines.length && !interim ? (
              <div className="live-empty">
                <div className="live-orb">
                  {session?.source === "mic" ? (
                    <Mic size={28} />
                  ) : (
                    <Play size={28} />
                  )}
                </div>
                {session?.source === "mic" && session.state === "running" ? (
                  <>
                    <h2>Listening…</h2>
                    <p>
                      Speak normally. Each sentence becomes a line,
                      <br />
                      and suggestions appear on the right.
                    </p>
                  </>
                ) : (
                  <>
                    <h2>Press Replay demo call</h2>
                    <p>Suggestions appear as people talk.</p>
                  </>
                )}
              </div>
            ) : (
              lines.map(l => (
                <TranscriptLine
                  key={`${l.sessionId}-${l.id}`}
                  line={l}
                  flash={flash === l.id}
                  isNew={!shown.current?.ids.has(l.id)}
                  speaking={voices.speaking === l.id}
                />
              ))
            )}
            {interim && (
              <article className="transcript-line interim" aria-live="off">
                <Avatar name="Speaker" tint={6} />
                <div>
                  <div className="transcript-meta">
                    <strong>Speaker</strong>
                    <span className="small muted">captioning…</span>
                  </div>
                  <p>{interim}</p>
                </div>
              </article>
            )}
            <div ref={bottom} />
          </div>
          {newLines && !auto && (
            <Button
              className="new-lines"
              onClick={() => {
                setAuto(true);
                setNewLines(false);
              }}
            >
              New lines ↓
            </Button>
          )}
          <footer className="people-strip" hidden={sharing}>
            <span className="micro muted">People</span>
            {people.map((p, i) => (
              <button
                type="button"
                key={p.id}
                className="people-strip-person"
                aria-label={`Open ${p.name} on the People map`}
                onClick={() =>
                  navigate(`/clients/${clientId}/people?person=${p.id}`)
                }
              >
                <Avatar name={p.name} tint={(i % 6) + 1} stance={p.stance} />
              </button>
            ))}
            {!people.length && (
              <span className="small muted">Meet the team as they speak</span>
            )}
          </footer>
        </section>
        <section
          className="live-panel suggestions-panel"
          aria-label="Suggestions"
        >
          <header className="live-panel-heading">
            <h2>Suggestions</h2>
            {fitCount > 0 && (
              <span className="small muted">{fitCount} matches</span>
            )}
          </header>
          <div className="suggestions-scroll">
            {session && heard && (
              <CallProfile
                heard={heard}
                people={sharing ? [] : people.map(p => p.name)}
              />
            )}
            {session && !sharing && (
              <StageHintBanner
                client={client}
                session={session}
                lines={lines}
                matched={engine?.stageHint()?.matchedWords}
                readOnly={past}
                onSwitch={stageId => {
                  save({
                    ...client,
                    stageId,
                    stageConfirmed: true,
                    updatedAt: new Date().toISOString(),
                  });
                  live.resolveStageHint(session);
                  toast(`Stage ${stageId} saved for ${client.name}`);
                }}
                onKeep={() => live.resolveStageHint(session)}
                onConfirm={() =>
                  save({
                    ...client,
                    stageConfirmed: true,
                    updatedAt: new Date().toISOString(),
                  })
                }
              />
            )}
            <SuggestionList
              cards={panel?.cards ?? []}
              rowFor={rowFor}
              lines={lines}
              readOnly={past}
              animate={!reduce}
              onJump={jump}
              onOpen={setDrawer}
              onPin={(r, row) => {
                if (!session) return;
                if (row && isOnBoard(row))
                  live.editSuggestion(row.id, {
                    pinnedAt: row.pinnedAt ? null : new Date().toISOString(),
                  });
                else
                  live.select(
                    session,
                    r.useCaseId,
                    row?.status === "pinned" ? "new" : "pinned",
                  );
              }}
              onDismiss={(r, row) => {
                if (!session) return;
                const before = row?.status ?? "new";
                live.select(session, r.useCaseId, "dismissed");
                toast("Suggestion dismissed", {
                  duration: 5000,
                  action: {
                    label: "Undo",
                    onClick: () => live.select(session, r.useCaseId, before),
                  },
                });
              }}
            />
            {!!panel?.more.length && (
              <details className="more-fit">
                <summary>
                  More that fit{" "}
                  <span className="small muted">{panel.more.length}</span>
                </summary>
                {panel.more.map(r => (
                  <Button
                    variant="ghost"
                    key={r.useCaseId}
                    onClick={() => setDrawer(r.useCaseId)}
                  >
                    {caseById(r.useCaseId)?.title}
                    <ArrowRight size={14} />
                  </Button>
                ))}
              </details>
            )}
          </div>
        </section>
      </div>
      <UseCaseDrawer
        item={useCases.find(u => u.id === drawer)}
        close={() => setDrawer(null)}
        clientName={client.name}
        onPin={() => {
          if (drawer) pin(client.id, drawer);
        }}
      />
      <ImportTranscript
        open={importOpen}
        onOpenChange={setImportOpen}
        onImport={(text, me) => {
          const entries = parseTranscript(text);
          if (!entries.length) {
            toast("No lines found. Paste lines like “Anna: …”.");
            return;
          }
          setSearch({});
          live.importTranscript(client.id, entries, me);
          setImportOpen(false);
          toast(
            `${entries.length} lines read from the transcript for ${client.name}`,
          );
        }}
      />
      <Overlay
        open={confirmNew}
        onOpenChange={setConfirmNew}
        title="Start a new call?"
        description="The previous transcript stays in history."
      >
        <div className="cc-row" style={{ justifyContent: "flex-end" }}>
          <Button onClick={() => setConfirmNew(false)}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              setConfirmNew(false);
              setSearch({});
              live.start(client.id, replaySpeed());
            }}
          >
            Start new call
          </Button>
        </div>
      </Overlay>
    </div>
  );
}

function LiveHeader({
  client,
  session,
  past,
  hasCards,
  voices,
  onReplay,
  onToggle,
  onWork,
  onBack,
  onImport,
}: {
  client: Client;
  session: Session | undefined;
  past: boolean;
  hasCards: boolean;
  voices: ReturnType<typeof useCallVoices>;
  onReplay: () => void;
  onToggle: () => void;
  onWork: () => void;
  onBack: () => void;
  onImport: () => void;
}) {
  const { live } = useWorkspace();
  const running = session?.state === "running" && !past;
  const ended = session?.state === "stopped";
  const mic = session?.source === "mic";
  const status = past
    ? "Earlier call"
    : ended
      ? "Call ended"
      : session
        ? running
          ? "Live"
          : "Paused"
        : "Ready";
  const source = past
    ? new Date(session!.startedAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      })
    : mic
      ? session?.demoCallId === "import"
        ? "Imported transcript"
        : live.captionsLabel
      : "";
  const captions = (
    <Tip
      label={
        live.captionsSupported
          ? "Caption your own call with the microphone"
          : "Chrome only"
      }
    >
      <span className="captions-wrap">
        <Button
          variant="secondary"
          disabled={!live.captionsSupported}
          onClick={() => live.startMic(client.id)}
        >
          <Mic size={16} />
          Start captions
        </Button>
      </span>
    </Tip>
  );
  const voiceToggle = voices.available && (
    <IconButton
      label={
        !voices.on
          ? "Voices off. Turn on"
          : voices.tooFast
            ? "Voices play at 1x and 2x. Switch to 1x"
            : "Voices on. Turn off"
      }
      aria-pressed={voices.on && !voices.tooFast}
      onClick={() => {
        const slowDown = () =>
          session &&
          session.source === "replay" &&
          session.speed > 2 &&
          live.update(session, { speed: 1 });
        if (!voices.on) {
          voices.setPreference(true);
          slowDown();
        } else if (voices.tooFast) slowDown();
        else voices.setPreference(false);
      }}
    >
      {voices.on && !voices.tooFast ? (
        <Volume2 size={18} />
      ) : (
        <VolumeX size={18} />
      )}
    </IconButton>
  );
  return (
    <section
      className={`live-header ${running ? "running" : ""}`}
      aria-label="Call controls"
    >
      <div className="live-status" role="status">
        <span className={running ? "live-dot" : "idle-dot"} />
        {status}
      </div>
      <output className="live-clock" data-testid="call-clock">
        {clock(session?.callTimeSec ?? 0)}
      </output>
      {source && <span className="live-source small">{source}</span>}
      {past ? (
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft size={16} />
          Back to the latest call
        </Button>
      ) : !session || ended ? (
        <>
          <Button variant={ended ? "secondary" : "cta"} onClick={onReplay}>
            <Play size={16} />
            {ended ? "Replay again" : "Replay demo call"}
          </Button>
          {voiceToggle}
          {captions}
          <Tip label="Paste a Meet, Teams, Zoom or note-taker transcript">
            <Button variant="ghost" onClick={onImport}>
              <FileText size={16} />
              Import
            </Button>
          </Tip>
        </>
      ) : mic ? (
        <IconButton
          label="Stop captions"
          onClick={() => live.update(session, { state: "stopped" })}
        >
          <Square size={16} />
        </IconButton>
      ) : (
        <>
          <IconButton
            label={running ? "Pause (Space)" : "Resume (Space)"}
            onClick={onToggle}
          >
            {running ? <Pause size={18} /> : <Play size={18} />}
          </IconButton>
          <Segmented
            label="Replay speed"
            options={["1x", "2x", "4x"]}
            value={`${session.speed}x`}
            onChange={s =>
              live.update(session, { speed: Number(s[0]) as 1 | 2 | 4 })
            }
          />
          <IconButton
            label="Stop"
            onClick={() => live.update(session, { state: "stopped" })}
          >
            <Square size={16} />
          </IconButton>
          {voiceToggle}
        </>
      )}
      {!past && (
        <Button
          variant="cta"
          className="work-cta"
          disabled={!hasCards}
          onClick={onWork}
        >
          Let's get to work
          <ArrowRight size={16} />
        </Button>
      )}
    </section>
  );
}

function TranscriptLine({
  line,
  flash,
  isNew,
  speaking,
}: {
  line: LiveLine;
  flash: boolean;
  isNew: boolean;
  speaking: boolean;
}) {
  const index = demoCall.speakers.findIndex(s => s.id === line.speakerId);
  const speaker = demoCall.speakers[index];
  return (
    <article
      id={`line-${line.id}`}
      data-line={line.id}
      className={`transcript-line ${speaker?.isConsultant ? "consultant" : ""} ${flash ? "flash" : ""} ${isNew ? "is-new" : ""} ${speaking ? "speaking" : ""}`}
    >
      <Avatar name={line.speakerLabel} tint={index >= 0 ? index + 1 : 6} />
      <div>
        <div className="transcript-meta">
          <strong>{line.speakerLabel}</strong>
          <span className="small muted">{speaker?.role}</span>
          <time>{clock(line.t)}</time>
        </div>
        <p>
          <Highlight text={line.text} matches={line.matches} />
        </p>
      </div>
    </article>
  );
}

/** The clause around the headcount words: "we're about 60 people now". */
export function hintClause(quote: string, matched?: string) {
  const at = matched ? quote.indexOf(matched) : -1;
  if (!matched || at < 0) return quote;
  const before = quote.slice(0, at);
  const after = quote.slice(at + matched.length);
  const start =
    Math.max(...[",", ".", "!", "?", ";"].map(c => before.lastIndexOf(c))) + 1;
  const end = after.search(/[,.;!?]/);
  return `${before.slice(start)}${matched}${end < 0 ? after : after.slice(0, end)}`
    .trim()
    .replace(/^(?:so|and|but|well|yeah|sure|ok|okay)\b[\s,]*/i, "");
}

const label = (group: "tools" | "teams" | "pains", id: string) =>
  vocab[group].find(t => t.id === id)?.label ?? id;

/** What the call has told us so far. Everything here was picked up by the app, live. */
function CallProfile({
  heard,
  people,
}: {
  heard: { tools: string[]; teams: string[]; pains: string[] };
  people: string[];
}) {
  const rows: [string, string[]][] = [
    ["Tools", heard.tools.map(id => label("tools", id))],
    ["Teams", heard.teams.map(id => label("teams", id))],
    ["Pains", heard.pains.map(id => label("pains", id))],
    ["People", people],
  ];
  const empty = !rows.some(([, v]) => v.length);
  return (
    <section className="call-profile" aria-label="Picked up on the call">
      <header>
        <Sparkles size={14} aria-hidden="true" />
        <span>Picked up on the call</span>
      </header>
      {empty ? (
        <p className="small muted">
          Listening for the stage, tools, teams, pains and people.
        </p>
      ) : (
        <dl>
          {rows
            .filter(([, v]) => v.length)
            .map(([name, values]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  {values.slice(0, 4).map(v => (
                    <span key={v} className="call-chip">
                      {v}
                    </span>
                  ))}
                  {values.length > 4 && (
                    <span className="small muted">+{values.length - 4}</span>
                  )}
                </dd>
              </div>
            ))}
        </dl>
      )}
    </section>
  );
}

function StageHintBanner({
  client,
  session,
  lines,
  matched,
  readOnly,
  onSwitch,
  onKeep,
  onConfirm,
}: {
  client: Client;
  session: Session;
  lines: LiveLine[];
  matched?: string;
  readOnly: boolean;
  onSwitch: (stageId: number) => void;
  onKeep: () => void;
  onConfirm?: () => void;
}) {
  const hint = session.stageHint;
  if (!hint) return null;
  const who = lines.find(l => l.id === hint.lineId)?.speakerLabel.split(" ")[0];
  const said = `${who && who !== "Speaker" ? who : "The client"} said “${hintClause(hint.quote, matched)}”`;
  if (hint.stageId === client.stageId) {
    const name = stages.find(s => s.id === hint.stageId)?.name;
    return (
      <div className="stage-hint" data-testid="stage-hint">
        <Check size={16} />
        <div>
          {said}: stage {hint.stageId}
          {name ? ` · ${name}` : ""} fits.
          {!client.stageConfirmed && !readOnly && onConfirm && (
            <div className="stage-hint-actions">
              <Button className="sm" onClick={onConfirm}>
                Confirm stage
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }
  if (hint.resolved || readOnly) return null;
  const name = stages.find(s => s.id === hint.stageId)?.name;
  return (
    <div className="stage-hint different" data-testid="stage-hint">
      <div>
        {said}. Sounds like stage {hint.stageId}
        {name ? ` · ${name}` : ""}. Switch?
        <div className="stage-hint-actions">
          <Button className="sm" onClick={() => onSwitch(hint.stageId)}>
            Switch
          </Button>
          <Button className="sm" variant="ghost" onClick={onKeep}>
            {client.stageId ? `Keep ${client.stageId}` : "Not now"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function SuggestionList({
  cards,
  rowFor,
  lines,
  readOnly,
  animate,
  onJump,
  onOpen,
  onPin,
  onDismiss,
}: {
  cards: RankedSuggestion[];
  rowFor: (useCaseId: string) => LiveSuggestion | undefined;
  lines: LiveLine[];
  readOnly: boolean;
  animate: boolean;
  onJump: (lineId: string) => void;
  onOpen: (useCaseId: string) => void;
  onPin: (r: RankedSuggestion, row: LiveSuggestion | undefined) => void;
  onDismiss: (r: RankedSuggestion, row: LiveSuggestion | undefined) => void;
}) {
  const seen = useRef<Set<string> | null>(null);
  const entering = useRef(new Map<string, number>());
  const [expanded, setExpanded] = useState<string | null>(null);
  // Cards already there when the screen opens do not slide in again.
  if (!seen.current) seen.current = new Set(cards.map(c => c.useCaseId));
  let sequence = 0;
  for (const c of cards) {
    if (!seen.current.has(c.useCaseId)) {
      seen.current.add(c.useCaseId);
      if (animate && !document.hidden)
        entering.current.set(c.useCaseId, sequence++ * 0.15);
    }
  }
  const newest = [...entering.current.keys()].at(-1);
  if (!cards.length) {
    return (
      <div className="suggestions-empty">
        <h3>Suggestions appear here as the call goes on.</h3>
        <p className="small muted">
          Only the client's words count. Start from proof.
        </p>
        <div className="cc-skeleton" aria-hidden="true">
          <div />
          <div />
          <div />
        </div>
      </div>
    );
  }
  return (
    <>
      <p className="sr-only" aria-live="polite">
        {newest ? `New suggestion: ${caseById(newest)?.title}` : ""}
      </p>
      <div className="suggestion-list">
        {cards.map(r => {
          const u = caseById(r.useCaseId)!;
          const row = rowFor(r.useCaseId);
          const pinned = !!row && isPanelPinned(row);
          const onBoard = !!row && isOnBoard(row);
          const ev = r.strongestEvidence;
          const source = lines.find(l => l.id === ev?.lineId);
          const enteringDelay = entering.current.get(r.useCaseId);
          const others = r.evidence.filter(q => q.lineId !== ev?.lineId);
          return (
            <motion.article
              key={r.useCaseId}
              layout="position"
              data-usecase={r.useCaseId}
              className={`suggestion-card ${pinned ? "pinned" : ""} ${enteringDelay !== undefined ? "is-new" : ""}`}
              style={
                enteringDelay !== undefined
                  ? { animationDelay: `${enteringDelay}s` }
                  : undefined
              }
              initial={
                enteringDelay !== undefined ? { opacity: 0, x: 16 } : false
              }
              animate={{ opacity: 1, x: 0 }}
              transition={{
                duration: 0.22,
                ease: [0.2, 0.8, 0.2, 1],
                delay: enteringDelay ?? 0,
                layout: { duration: 0.2, delay: 0 },
              }}
              onAnimationComplete={() => entering.current.delete(r.useCaseId)}
            >
              <div className="suggestion-title">
                <h3>{u.title}</h3>
                <ScoreDots score={r.score} />
              </div>
              {onBoard && <span className="on-board small">On the board</span>}
              {ev ? (
                <button
                  type="button"
                  className="evidence-quote"
                  onClick={() => onJump(ev.lineId)}
                >
                  <em>“{ev.quote}”</em>
                  <span>
                    {source?.speakerLabel ?? "Client"} · {clock(source?.t ?? 0)}
                  </span>
                </button>
              ) : (
                <p className="evidence-quote static small muted">
                  Pinned from library
                </p>
              )}
              {others.length > 0 && (
                <div className="evidence-controls">
                  <Button
                    variant="ghost"
                    className="more-evidence"
                    aria-expanded={expanded === r.useCaseId}
                    onClick={() =>
                      setExpanded(expanded === r.useCaseId ? null : r.useCaseId)
                    }
                  >
                    {expanded === r.useCaseId
                      ? "Less"
                      : `+${others.length} more`}
                  </Button>
                </div>
              )}
              {expanded === r.useCaseId && (
                <div className="evidence-more">
                  {others.map(q => {
                    const line = lines.find(l => l.id === q.lineId);
                    return (
                      <button
                        key={q.lineId}
                        type="button"
                        className="evidence-quote"
                        onClick={() => onJump(q.lineId)}
                      >
                        <em>“{q.quote}”</em>
                        <span>
                          {line?.speakerLabel ?? "Client"} ·{" "}
                          {clock(line?.t ?? 0)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              <footer className="suggestion-footer">
                <div className="proof-caption">
                  {u.proof.stat ? (
                    <>
                      <strong>{u.proof.stat}</strong>
                      <span>{u.proof.customer}</span>
                    </>
                  ) : (
                    <span>
                      {u.proof.type === "consultant-idea"
                        ? "Consultant idea · no public proof yet"
                        : "Viktor page"}
                    </span>
                  )}
                </div>
                <div className="suggestion-actions">
                  {!readOnly && (
                    <IconButton
                      label={pinned ? "Unpin" : "Pin"}
                      aria-pressed={pinned}
                      onClick={() => onPin(r, row)}
                    >
                      <Pin size={16} fill={pinned ? "currentColor" : "none"} />
                    </IconButton>
                  )}
                  {!readOnly && !onBoard && (
                    <IconButton
                      label="Dismiss"
                      onClick={() => onDismiss(r, row)}
                    >
                      <X size={16} />
                    </IconButton>
                  )}
                  <IconButton
                    label="Open use case"
                    onClick={() => onOpen(u.id)}
                  >
                    <ExternalLink size={16} />
                  </IconButton>
                </div>
              </footer>
            </motion.article>
          );
        })}
      </div>
    </>
  );
}

const SAMPLE = `Anna Kowalczyk (00:05): We're about 60 people now.
Tomasz Lis (00:18): Every Monday I build the sales report by hand.`;

/** Paste a transcript; lists every source and whether it works now or needs Viktor to connect it. */
function ImportTranscript({
  open,
  onOpenChange,
  onImport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (text: string, consultantName: string) => void;
}) {
  const [text, setText] = useState(""),
    [me, setMe] = useState("Wiktor");
  return (
    <Overlay
      open={open}
      onOpenChange={onOpenChange}
      title="Import a call transcript"
      description="Speaker names come through, so the People map knows who said what."
    >
      <div className="import-transcript">
        <ul className="source-list">
          {transcriptSources.map(src => (
            <li key={src.id}>
              <span className={`source-status ${src.status}`}>
                {src.status === "ready" ? "Works now" : "Viktor connects"}
              </span>
              <strong>{src.label}</strong>
              <span className="small muted">{src.how}</span>
            </li>
          ))}
        </ul>
        <label className="intake-field">
          Transcript
          <textarea
            rows={8}
            value={text}
            placeholder={SAMPLE}
            onChange={e => setText(e.target.value)}
          />
        </label>
        <label className="intake-field">
          Your name in the transcript (your lines are context, not evidence)
          <input value={me} onChange={e => setMe(e.target.value)} />
        </label>
        <div className="cc-row" style={{ justifyContent: "flex-end" }}>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!text.trim()}
            onClick={() => onImport(text, me)}
          >
            Read transcript
          </Button>
        </div>
      </div>
    </Overlay>
  );
}

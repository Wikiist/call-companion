import { motion, useReducedMotion } from "framer-motion";
import {
  BriefcaseBusiness,
  ChevronDown,
  Copy,
  ExternalLink,
  GripVertical,
  Printer,
  Send,
  UserRound,
} from "lucide-react";
import { type DragEvent, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";
import { fillDrafts } from "../engine/engine";
import type { EngineClient, UseCase } from "../engine/types";
import { Button, Card, Chip, DraftBlock, Menu, MenuItem, Tip } from "./kit";
import type { LivePerson, LiveSuggestion } from "./liveStore";
import { useCases, vocab } from "./seed";
import { useWorkspace } from "./store";
import { send as sendToViktor } from "./viktorHandoff";
import "./work.css";

const statuses = ["proposed", "agreed", "started"] as const;
type BoardStatus = (typeof statuses)[number];
const statusLabel = (s: BoardStatus) => s[0].toUpperCase() + s.slice(1);
/** What each column means for the client, so Agreed and Started are not confused. */
const statusAbout: Record<BoardStatus, string> = {
  proposed: "Suggested on the call. Not discussed yet.",
  agreed: "The client said yes. Next: connect the tools.",
  started: "Viktor is set up and running it.",
};
export const teamLabel = (id: string) =>
  vocab.teams.find(t => t.id === id)?.label ?? "Other";
export const timeLabel = (n: number) =>
  `${Math.floor(n / 60)}:${Math.floor(n % 60)
    .toString()
    .padStart(2, "0")}`;
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied");
  } catch {
    toast("Couldn't copy. Try again.");
  }
}
const caseOf = (s: LiveSuggestion) => useCases.find(u => u.id === s.useCaseId);
const personName = (people: LivePerson[], id: string | null) =>
  people.find(p => p.id === id)?.name;

/** Slack mrkdwn summary of the proposed cards (02-screens.md, Work board). */
export function slackSummary(
  clientName: string,
  cards: LiveSuggestion[],
  people: LivePerson[],
) {
  const proposed = cards.filter(s => s.status === "proposed");
  const items = proposed.map(s => {
    const u = caseOf(s);
    if (!u) return "";
    const owner = personName(people, s.ownerPersonId);
    return `• *${u.title}*${owner ? ` (owner: ${owner})` : ""}\n  First step: ${u.firstStep}`;
  });
  return [`*${clientName}: proposed work with Viktor*`, ...items].join("\n");
}

/** Top bar actions for the Work board (02-screens.md: "right actions"). */
export function BoardActions() {
  const { clientId } = useParams();
  const { clients, suggestions, live } = useWorkspace();
  const client = clients.find(c => c.id === clientId);
  if (!client) return null;
  const cards = suggestions
    .filter(
      s =>
        s.clientId === clientId &&
        (statuses as readonly string[]).includes(s.status),
    )
    .sort((a, b) => (a.boardOrder ?? 0) - (b.boardOrder ?? 0));
  const people = live.people.filter(p => p.clientId === clientId);
  return (
    <div className="work-actions">
      <Tip label="Copy the proposed work as a Slack message">
        <Button
          aria-label="Copy as Slack message"
          disabled={!cards.some(s => s.status === "proposed")}
          onClick={() =>
            void copyText(slackSummary(client.name, cards, people))
          }
        >
          <Copy size={16} />
          <span className="work-action-label">Copy as Slack message</span>
        </Button>
      </Tip>
      <Tip label="Print the board">
        <Button
          aria-label="Print"
          disabled={!cards.length}
          onClick={() => window.print()}
        >
          <Printer size={16} />
          <span className="work-action-label">Print</span>
        </Button>
      </Tip>
    </div>
  );
}

export function Board() {
  const { clientId } = useParams();
  const { clients, suggestions, live } = useWorkspace();
  const client = clients.find(c => c.id === clientId);
  const session = live.sessions.filter(s => s.clientId === clientId).at(-1);
  const people = live.people.filter(p => p.clientId === clientId);
  const cards = suggestions
    .filter(
      s =>
        s.clientId === clientId &&
        (statuses as readonly string[]).includes(s.status),
    )
    .sort((a, b) => (a.boardOrder ?? 0) - (b.boardOrder ?? 0));
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{
    status: BoardStatus;
    index: number;
  } | null>(null);
  const columns = useRef(new Map<BoardStatus, HTMLElement>());
  if (!client) {
    return (
      <Card className="cc-empty">
        <BriefcaseBusiness size={32} />
        <h2>Client not found</h2>
        <p>Pick a client to open their board.</p>
        <Link className="cc-button primary" to="/clients">
          Choose a client
        </Link>
      </Card>
    );
  }
  const inColumn = (status: BoardStatus) =>
    cards.filter(s => s.status === status);
  const move = (id: string, status: BoardStatus, index: number) => {
    const moving = cards.find(c => c.id === id);
    if (!moving) return;
    const target = inColumn(status).filter(c => c.id !== id);
    target.splice(Math.max(0, Math.min(index, target.length)), 0, moving);
    const patches = target.map((c, i) => ({
      id: c.id,
      patch: { status, boardOrder: i } as Partial<LiveSuggestion>,
    }));
    if (moving.status !== status) {
      const rest = inColumn(moving.status as BoardStatus).filter(
        c => c.id !== id,
      );
      for (const [i, c] of rest.entries())
        patches.push({ id: c.id, patch: { boardOrder: i } });
    }
    live.editSuggestions(patches);
  };
  const dropIndex = (status: BoardStatus, y: number) => {
    const column = columns.current.get(status);
    const items = [
      ...(column?.querySelectorAll<HTMLElement>(".work-card:not(.dragging)") ??
        []),
    ];
    const i = items.findIndex(el => {
      const box = el.getBoundingClientRect();
      return y < box.top + box.height / 2;
    });
    return i < 0 ? items.length : i;
  };
  const onDragOver = (status: BoardStatus) => (e: DragEvent) => {
    if (!dragId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const index = dropIndex(status, e.clientY);
    if (drop?.status !== status || drop.index !== index)
      setDrop({ status, index });
  };
  const onDrop = (status: BoardStatus) => (e: DragEvent) => {
    e.preventDefault();
    const id = dragId ?? e.dataTransfer.getData("text/plain");
    if (id) {
      const from = cards.find(c => c.id === id)?.status;
      move(id, status, dropIndex(status, e.clientY));
      if (from !== status) toast(`Moved to ${statusLabel(status)}`);
    }
    setDragId(null);
    setDrop(null);
  };
  return (
    <div className="work-screen">
      <h1 className="print-only">{client.name} · Work board</h1>
      <Card className="board-summary">
        <div className="board-total">{cards.length}</div>
        <div>
          <h2>
            {cards.length === 1
              ? "use case ready to start"
              : "use cases ready to start"}
          </h2>
        </div>
        <p className="small muted summary-date">
          {session ? (
            <>
              From the call on{" "}
              {new Date(session.startedAt).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
              })}{" "}
              · {timeLabel(session.callTimeSec)}
            </>
          ) : (
            "No call yet"
          )}
        </p>
      </Card>
      {!cards.length ? (
        <Card className="cc-empty">
          <BriefcaseBusiness size={32} />
          <h2>Nothing here yet</h2>
          <p>Pin suggestions on the Live call, then press Let's get to work.</p>
          <Link className="cc-button primary" to={`/clients/${clientId}/live`}>
            Go to Live call
          </Link>
        </Card>
      ) : (
        <div className="board-columns">
          {statuses.map(status => {
            const list = inColumn(status);
            const isTarget = drop?.status === status;
            return (
              <section
                className={`board-column ${isTarget ? "drop" : ""}`}
                key={status}
                aria-label={`${statusLabel(status)}, ${list.length} cards`}
                ref={el => {
                  if (el) columns.current.set(status, el);
                }}
                onDragOver={onDragOver(status)}
                onDragLeave={e => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node))
                    setDrop(null);
                }}
                onDrop={onDrop(status)}
              >
                <header>
                  <h3>{statusLabel(status)}</h3>
                  <Chip>{list.length}</Chip>
                </header>
                <p className="column-about small muted">
                  {statusAbout[status]}
                </p>
                {list.map((s, i) => (
                  <WorkCard
                    key={s.id}
                    suggestion={s}
                    client={client as EngineClient}
                    people={people}
                    dragging={dragId === s.id}
                    dropBefore={isTarget && drop.index === i && dragId !== s.id}
                    position={{ index: i, count: list.length }}
                    onDragStart={() => setDragId(s.id)}
                    onDragEnd={() => {
                      setDragId(null);
                      setDrop(null);
                    }}
                    onMove={(next, index) => {
                      move(s.id, next, index);
                      toast(
                        next === status
                          ? index < i
                            ? "Moved up"
                            : "Moved down"
                          : `Moved to ${statusLabel(next)}`,
                      );
                    }}
                    columnSize={(st: BoardStatus) => inColumn(st).length}
                  />
                ))}
                {isTarget &&
                  drop.index >= list.filter(c => c.id !== dragId).length && (
                    <div className="drop-line" aria-hidden="true" />
                  )}
                {!list.length && (
                  <p className="column-empty small muted">
                    {dragId
                      ? "Drop here"
                      : "Move a card here when you're ready."}
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function WorkCard({
  suggestion: s,
  client,
  people,
  dragging,
  dropBefore,
  position,
  onDragStart,
  onDragEnd,
  onMove,
  columnSize,
}: {
  suggestion: LiveSuggestion;
  client: EngineClient;
  people: LivePerson[];
  dragging: boolean;
  dropBefore: boolean;
  position: { index: number; count: number };
  onDragStart: () => void;
  onDragEnd: () => void;
  onMove: (status: BoardStatus, index: number) => void;
  columnSize: (status: BoardStatus) => number;
}) {
  const { live } = useWorkspace();
  const [open, setOpen] = useState(false),
    [armed, setArmed] = useState(false);
  const reduce = useReducedMotion();
  const u = useCases.find(x => x.id === s.useCaseId);
  if (!u) return null;
  const owner = people.find(p => p.id === s.ownerPersonId);
  const sessionIds = new Set(
    live.sessions.filter(x => x.clientId === client.id).map(x => x.id),
  );
  const session = live.sessions.filter(x => x.clientId === client.id).at(-1);
  const ranked = session
    ? live
        .engine(session)
        .ranking()
        .find(r => r.useCaseId === s.useCaseId)
    : undefined;
  const quote = ranked?.strongestEvidence ?? s.evidence.at(-1);
  const quoteLine = quote
    ? (live.lines.find(
        l => l.id === quote.lineId && l.sessionId === s.sessionId,
      ) ??
      live.lines.find(
        l => l.id === quote.lineId && sessionIds.has(l.sessionId),
      ))
    : undefined;
  const drafts = {
    // Tools named on the call count as the client's tools in the drafts.
    ...fillDrafts(
      {
        client: {
          ...client,
          tools: [
            ...new Set([
              ...client.tools,
              ...(session ? live.engine(session).toolsHeard() : []),
            ]),
          ],
        },
        vocab,
      },
      u as UseCase,
      owner ?? null,
    ),
    ...s.draftEdits,
  };
  const update = (patch: Partial<LiveSuggestion>) =>
    live.editSuggestion(s.id, patch);
  /** The brief Viktor needs to start: the job, the client's words, owner, tools and the drafts. */
  const handOff = async () => {
    const result = await sendToViktor({
      client: client.name,
      useCase: u.title,
      summary: u.summary,
      quote: quote?.quote ?? null,
      owner: owner?.name ?? null,
      tools: client.tools.map(
        id => vocab.tools.find(t => t.id === id)?.label ?? id,
      ),
      firstStep: u.firstStep,
      prompt: drafts.viktorPrompt,
      skill: drafts.skillOutline,
      slackIntro: drafts.slackIntro,
      proofUrl: u.proof.url,
    });
    toast(
      result === "sent"
        ? "Viktor started a new chat with this brief"
        : result === "copied"
          ? "Brief copied. Paste it into a new Viktor chat to start."
          : "Couldn't copy the brief. Try again.",
    );
  };
  const status = s.status as BoardStatus;
  return (
    <>
      {dropBefore && <div className="drop-line" aria-hidden="true" />}
      <motion.article
        layout={reduce ? false : "position"}
        transition={{ layout: { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] } }}
        className={`work-card ${dragging ? "dragging" : ""}`}
        data-usecase={s.useCaseId}
        draggable={armed}
        onDragStartCapture={(e: DragEvent) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", s.id);
          onDragStart();
        }}
        onDragEndCapture={() => {
          setArmed(false);
          onDragEnd();
        }}
      >
        <span
          className="drag-handle"
          aria-hidden="true"
          title="Drag to move"
          onPointerDown={() => setArmed(true)}
          onPointerUp={() => setArmed(false)}
        >
          <GripVertical size={16} />
        </span>
        <h3>{u.title}</h3>
        <div className="work-card-meta">
          <span className="cc-chip" title={teamLabel(u.teams[0])}>
            {teamLabel(u.teams[0])}
          </span>
          <Menu
            ariaLabel={`Owner: ${owner?.name ?? "Team"}. Change owner`}
            label={
              <>
                <UserRound size={14} />
                {owner?.name.split(" ")[0] ?? "Team"}
              </>
            }
          >
            {people.map(p => (
              <MenuItem
                key={p.id}
                onSelect={() => update({ ownerPersonId: p.id })}
              >
                {p.name}
                <span className="small muted">{p.role}</span>
              </MenuItem>
            ))}
            {!people.length && (
              <MenuItem onSelect={() => {}}>No people yet</MenuItem>
            )}
          </Menu>
          <span className="work-card-move">
            <Menu label="Move">
              {position.index > 0 && (
                <MenuItem onSelect={() => onMove(status, position.index - 1)}>
                  Move up
                </MenuItem>
              )}
              {position.index < position.count - 1 && (
                <MenuItem onSelect={() => onMove(status, position.index + 1)}>
                  Move down
                </MenuItem>
              )}
              {statuses
                .filter(x => x !== status)
                .map(x => (
                  <MenuItem key={x} onSelect={() => onMove(x, columnSize(x))}>
                    Move to {statusLabel(x)}
                  </MenuItem>
                ))}
            </Menu>
          </span>
        </div>
        <blockquote>
          {quote ? (
            <>
              <span className="quote-text" title={quote.quote}>
                “{quote.quote}”
              </span>
              <cite>
                {quoteLine?.speakerLabel ?? "From the call"}
                {quoteLine ? ` · ${timeLabel(quoteLine.t)}` : ""}
              </cite>
            </>
          ) : (
            <>Pinned from library</>
          )}
        </blockquote>
        <footer className="work-proof">
          {u.proof.type === "consultant-idea" ? (
            <span className="cc-proof consultant-idea">Consultant idea</span>
          ) : u.proof.stat ? (
            <p className="small">
              <strong>{u.proof.stat}</strong>
              {u.proof.customer && (
                <span className="muted"> · {u.proof.customer}</span>
              )}
            </p>
          ) : null}
          <div className="work-card-controls">
            <Button
              variant="ghost"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <ChevronDown
                size={16}
                className={open ? "chevron open" : "chevron"}
              />
              3 drafts
            </Button>
            {(status === "agreed" || status === "started") && (
              <Button variant="ghost" onClick={() => void handOff()}>
                <Send size={14} />
                Send to Viktor
              </Button>
            )}
            {u.proof.url && u.proof.type !== "consultant-idea" && (
              <a
                href={u.proof.url}
                target="_blank"
                rel="noreferrer"
                className="cc-source"
              >
                Read on viktor.com
                <ExternalLink size={14} />
              </a>
            )}
          </div>
        </footer>
        <div className={`work-drafts ${open ? "expanded" : ""}`}>
          {(["viktorPrompt", "skillOutline", "slackIntro"] as const).map(
            key => (
              <EditableDraft
                key={key}
                label={
                  {
                    viktorPrompt: "Prompt for Viktor",
                    skillOutline: "Skill outline",
                    slackIntro: "Slack intro",
                  }[key]
                }
                text={drafts[key]}
                onSave={text =>
                  update({ draftEdits: { ...s.draftEdits, [key]: text } })
                }
              />
            ),
          )}
        </div>
      </motion.article>
    </>
  );
}

function EditableDraft({
  label,
  text,
  onSave,
}: {
  label: string;
  text: string;
  onSave: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false),
    [value, setValue] = useState(text);
  if (editing) {
    return (
      <div className="editable-draft">
        <div className="cc-inset">
          <label className="micro">
            {label}
            <textarea
              aria-label={`Edit ${label}`}
              className="cc-input cc-textarea"
              value={value}
              onChange={e => setValue(e.target.value)}
            />
          </label>
          <div className="cc-row">
            <Button
              variant="primary"
              className="sm"
              onClick={() => {
                onSave(value);
                setEditing(false);
                toast("Draft saved");
              }}
            >
              Save draft
            </Button>
            <Button
              variant="ghost"
              className="sm"
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="editable-draft">
      <DraftBlock label={label} text={text} />
      <Button
        className="draft-edit"
        variant="ghost"
        aria-label={`Edit ${label}`}
        onClick={() => {
          setValue(text);
          setEditing(true);
        }}
      >
        Edit
      </Button>
    </div>
  );
}

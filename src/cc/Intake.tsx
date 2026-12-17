import { Sparkles } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { has, norm } from "../engine/engine";
import { useClientView } from "./clientView";
import {
  Button,
  Card,
  Chip,
  Menu,
  MenuItem,
  Overlay,
  StageChip,
  Tip,
} from "./kit";
import { hintClause } from "./Live";
import {
  type Client,
  menuTools,
  painGroups,
  questions,
  STAGE_COLORS,
  stages,
  vocab,
} from "./seed";
import { useWorkspace } from "./store";
import "./intake.css";

const suggestedStage = (n: number | null) =>
  n === null
    ? undefined
    : stages.find(
        s =>
          s.headcountMin !== null &&
          n >= s.headcountMin &&
          (s.headcountMax === null || n <= s.headcountMax),
      );
type Question = (typeof questions.questions)[number];
function visible(q: Question, c: Client) {
  if (!q.showIf) return true;
  const [rule, value] = q.showIf.split(":");
  if (rule === "empty") {
    const v = c[value as keyof Client];
    return v === null || v === "" || (Array.isArray(v) && !v.length);
  }
  if (rule === "hasPain") return c.pains.includes(value);
  const [a, b] = value.split("-").map(Number);
  return c.stageId !== null && c.stageId >= a && c.stageId <= b;
}
function Field({
  label,
  value,
  onSave,
  number = false,
  multiline = false,
}: {
  label: string;
  value: string | number | null;
  onSave: (v: string) => void;
  number?: boolean;
  multiline?: boolean;
}) {
  const [draft, setDraft] = useState(String(value ?? ""));
  useEffect(() => setDraft(String(value ?? "")), [value]);
  const props = {
    value: draft,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft(e.target.value),
    onBlur: () => {
      if (draft !== String(value ?? "")) onSave(draft);
    },
  };
  return (
    <label className="intake-field">
      <span>{label}</span>
      {multiline ? (
        <textarea rows={6} {...props} />
      ) : (
        <input
          type={number ? "number" : "text"}
          min={number ? 0 : undefined}
          {...props}
        />
      )}
    </label>
  );
}
export function NewClientButton() {
  const [open, setOpen] = useState(false),
    [name, setName] = useState(""),
    [headcount, setHeadcount] = useState(""),
    [industry, setIndustry] = useState("");
  const { save, setActiveId } = useWorkspace();
  const navigate = useNavigate();
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        New client
      </Button>
      <Overlay open={open} onOpenChange={setOpen} title="New client">
        <form
          className="cc-stack"
          onSubmit={e => {
            e.preventDefault();
            if (!name.trim()) return;
            const now = new Date().toISOString(),
              id = crypto.randomUUID();
            save({
              id,
              name: name.trim(),
              headcount: headcount ? Number(headcount) : null,
              industry,
              website: "",
              country: "",
              isDemo: false,
              tools: [],
              teams: [],
              pains: [],
              notes: "",
              stageId: null,
              stageConfirmed: false,
              createdAt: now,
              updatedAt: now,
            });
            setActiveId(id);
            setOpen(false);
            setName("");
            setHeadcount("");
            setIndustry("");
            navigate(`/clients/${id}/intake`);
          }}
        >
          <label className="intake-field">
            Name
            <input
              required
              value={name}
              onChange={e => setName(e.target.value)}
            />
          </label>
          <label className="intake-field">
            Headcount
            <input
              type="number"
              min="0"
              value={headcount}
              onChange={e => setHeadcount(e.target.value)}
            />
          </label>
          <label className="intake-field">
            Industry
            <input
              value={industry}
              onChange={e => setIndustry(e.target.value)}
            />
          </label>
          <div className="cc-row intake-actions">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">
              Create
            </Button>
          </div>
        </form>
      </Overlay>
    </>
  );
}
/** "Today", "Yesterday", "3 days ago", then a date. */
export function relativeDay(iso: string, now = new Date()) {
  const day = (d: Date) =>
    Math.floor(
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() /
        86_400_000,
    );
  const diff = day(now) - day(new Date(iso));
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return `${diff} days ago`;
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
}
export function Clients() {
  const { clients, remove, setActiveId, reset, live } = useWorkspace();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState<Client | null>(null);
  const open = (c: Client) => {
    setActiveId(c.id);
    navigate(
      `/clients/${c.id}/${c.stageConfirmed && c.tools.length && c.teams.length && c.pains.length ? "live" : "intake"}`,
    );
  };
  const lastCall = (c: Client) =>
    live.sessions.filter(s => s.clientId === c.id).at(-1);
  return (
    <div className="cc-stack">
      {clients.length ? (
        <Card className="clients-table">
          <table>
            <thead>
              <tr>
                {[
                  "Client",
                  "Stage",
                  "Headcount",
                  "Industry",
                  "Last call",
                  "",
                ].map((h, i) => (
                  <th key={i}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {clients.map(c => (
                <tr key={c.id} onClick={() => open(c)}>
                  <td>
                    <button
                      className="client-name"
                      onClick={e => {
                        e.stopPropagation();
                        open(c);
                      }}
                    >
                      {c.name}
                    </button>
                    {c.isDemo && (
                      <span className="cc-demo-tag">Demo client, made up</span>
                    )}
                  </td>
                  <td>
                    {c.stageId ? (
                      <span className="small">
                        {c.stageId} {stages.find(s => s.id === c.stageId)?.name}
                      </span>
                    ) : (
                      <span className="small muted">Not set</span>
                    )}
                  </td>
                  <td>{c.headcount ?? "—"}</td>
                  <td>{c.industry || "—"}</td>
                  <td className="small muted">
                    {lastCall(c)
                      ? relativeDay(lastCall(c)!.startedAt)
                      : "No calls yet"}
                  </td>
                  <td onClick={e => e.stopPropagation()}>
                    <Menu label="Actions">
                      <MenuItem onSelect={() => open(c)}>Open</MenuItem>
                      <MenuItem onSelect={() => setDeleting(c)}>
                        Delete
                      </MenuItem>
                    </Menu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <Card>
          <div className="cc-empty">
            <h2>No clients yet</h2>
            <p>Create a client to prepare for a call.</p>
            <NewClientButton />
            <Button variant="ghost" onClick={reset}>
              Load the demo client
            </Button>
          </div>
        </Card>
      )}
      {clients.length > 0 && <PainPatterns clients={clients} />}
      <Overlay
        open={!!deleting}
        onOpenChange={o => {
          if (!o) setDeleting(null);
        }}
        title={`Delete ${deleting?.name ?? "client"}?`}
        description="Their calls, work board and people map go too. This can't be undone."
      >
        <div className="cc-row" style={{ justifyContent: "flex-end" }}>
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              if (deleting) remove(deleting.id);
              setDeleting(null);
            }}
          >
            Delete
          </Button>
        </div>
      </Overlay>
    </div>
  );
}
export function Intake() {
  const { clientId } = useParams();
  const { clients } = useWorkspace();
  const client = clients.find(c => c.id === clientId);
  return client ? (
    <IntakeClient key={client.id} client={client} />
  ) : (
    <Card>
      <h2>Client not found</h2>
      <p>Pick a client from Clients.</p>
    </Card>
  );
}
function IntakeClient({ client: c }: { client: Client }) {
  const { save, answers, answer, live } = useWorkspace(),
    navigate = useNavigate();
  const sharing = useClientView();
  // What the latest call picked up for this client, to mark it on the profile.
  const lastCall = live.sessions.filter(s => s.clientId === c.id).at(-1);
  const callEngine = lastCall ? live.engine(lastCall) : null;
  const heard = callEngine?.heard() ?? { tools: [], teams: [], pains: [] };
  const callHint = callEngine?.stageHint() ?? null;
  const stageFromCall =
    !!callHint && callHint.stageId === c.stageId ? callHint : null;
  const [flash, setFlash] = useState(""),
    [text, setText] = useState(""),
    [typing, setTyping] = useState(true);
  const list = useRef<HTMLDivElement>(null),
    activeQuestion = useRef<HTMLDivElement>(null);
  const history = answers.filter(a => a.clientId === c.id);
  const q = questions.questions.find(
    q => !history.some(a => a.questionId === q.id) && visible(q, c),
  );
  const suggestion = suggestedStage(c.headcount);
  useEffect(() => {
    setTyping(true);
    const t = setTimeout(() => setTyping(false), 600);
    return () => clearTimeout(t);
  }, [q?.id]);
  useEffect(() => {
    const panel = list.current,
      active = activeQuestion.current;
    if (panel)
      panel.scrollTo({
        top: active ? active.offsetTop : panel.scrollHeight,
        behavior: "instant",
      });
  }, [q?.id, typing, history.length]);
  const update = (patch: Partial<Client>, field = "") => {
    save({ ...c, ...patch, updatedAt: new Date().toISOString() });
    if (field) {
      setFlash(field);
      setTimeout(() => setFlash(""), 600);
    }
  };
  const respond = (value: string, skipped = false) => {
    if (!q || (!value.trim() && !skipped)) return;
    let patch: Partial<Client> = {};
    const fills = q.fills;
    if (!skipped && fills) {
      if (fills.parse === "number") {
        const n = value.match(/\d+/);
        patch = n
          ? { headcount: Number(n[0]) }
          : {
              headcount: null,
              notes: [c.notes, "Founder only"].filter(Boolean).join("\n"),
            };
      } else if (fills.parse === "text") {
        patch =
          fills.field === "notes"
            ? {
                notes: [c.notes, `${q.id}: ${value}`]
                  .filter(Boolean)
                  .join("\n"),
              }
            : { [fills.field]: value };
      } else {
        const group = fills.parse as "tools" | "teams" | "pains";
        // Whole words only, so any of the ~600 apps can be named in an answer.
        const said = norm(value);
        const ids = vocab[group]
          .filter(v =>
            [v.label, ...v.phrases].some(p => has(said, norm(p).trim())),
          )
          .map(v => v.id);
        patch = {
          [group]: [...new Set([...c[group], ...ids])].slice(
            0,
            group === "pains" ? 5 : undefined,
          ),
        };
      }
      update(patch, fills.field);
    }
    answer({
      id: crypto.randomUUID(),
      clientId: c.id,
      questionId: q.id,
      answer: value,
      skipped,
      createdAt: new Date().toISOString(),
    });
    setText("");
  };
  const options = q?.options.length
    ? q.options
    : q?.fills && ["tools", "teams", "pains"].includes(q.fills.parse)
      ? (q.fills.parse === "tools"
          ? menuTools
          : vocab[q.fills.parse as "teams" | "pains"]
        ).map(v => v.label)
      : [];
  return (
    <div className={`intake-page ${sharing ? "sharing" : ""}`}>
      <section
        className="intake-stage-band"
        aria-label="Company stage"
        hidden={sharing}
      >
        <div className="intake-phases" aria-hidden="true">
          <span style={{ gridColumn: "1 / span 3" }}>Founder-led</span>
          <span style={{ gridColumn: "4 / span 3" }}>Small team</span>
          <span style={{ gridColumn: "7 / span 4" }}>Scaling</span>
        </div>
        <div className="intake-track">
          {stages.map(s => (
            <Tip
              key={s.id}
              label={s.id < 4 ? "Pick from what the founder tells you" : s.size}
            >
              <div
                className={s.id === suggestion?.id ? "stage-suggestion" : ""}
                style={
                  {
                    "--stage-bg": STAGE_COLORS[s.id].bg,
                    "--stage-ink": STAGE_COLORS[s.id].ink,
                  } as CSSProperties
                }
              >
                <StageChip
                  id={s.id}
                  name={s.name}
                  state={
                    c.stageId === s.id
                      ? c.stageConfirmed
                        ? "confirmed"
                        : "selected"
                      : suggestion?.id === s.id
                        ? "suggested"
                        : c.stageId && s.id < c.stageId
                          ? "passed"
                          : "default"
                  }
                  onClick={() =>
                    update({ stageId: s.id, stageConfirmed: true })
                  }
                />
              </div>
            </Tip>
          ))}
        </div>
        <p className="small muted stage-caption">
          {stageFromCall ? (
            <span className="from-call">
              <Sparkles size={14} aria-hidden="true" />
              Picked from the call: “
              {hintClause(stageFromCall.quote, stageFromCall.matchedWords)}”.
              {!c.stageConfirmed && " Click the stage to confirm."}
            </span>
          ) : c.stageConfirmed ? (
            "Confirmed by you."
          ) : suggestion ? (
            `Suggested from headcount: stage ${suggestion.id}. Click a stage to confirm.`
          ) : (
            "Pick a stage, or start the call: it is picked from what the client says."
          )}
        </p>
      </section>
      <div className="intake-columns">
        <Card className="cc-panel profile-panel">
          <div className="cc-row between">
            <h2>Client profile</h2>
          </div>
          <section className="cc-stack">
            <h3>Company</h3>
            <div className="company-grid">
              {(
                ["name", "headcount", "industry", "website", "country"] as const
              ).map(f => (
                <div key={f} className={flash === f ? "field-flash" : ""}>
                  <Field
                    label={
                      f === "name"
                        ? "Company name"
                        : f === "website"
                          ? "Website (optional)"
                          : f[0].toUpperCase() + f.slice(1)
                    }
                    value={c[f]}
                    number={f === "headcount"}
                    onSave={v =>
                      update({
                        [f]:
                          f === "headcount"
                            ? v === ""
                              ? null
                              : Math.max(0, Number(v))
                            : v.trim() || (f === "name" ? c.name : ""),
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </section>
          {(["tools", "teams", "pains"] as const).map(group => (
            <ChipGroup
              key={group}
              group={group}
              client={c}
              heard={heard[group]}
              flash={flash === group}
              onChange={ids => update({ [group]: ids })}
            />
          ))}
          <div className={flash === "notes" ? "field-flash" : ""}>
            <Field
              label="Notes"
              multiline
              value={c.notes}
              onSave={notes => update({ notes })}
            />
          </div>
        </Card>
        <Card className="cc-panel intake-chat">
          <div>
            <h2>Intake chat</h2>
          </div>
          <div className="chat-messages" ref={list} aria-live="polite">
            {history.map(a => (
              <div className="chat-pair" key={a.id}>
                <div className="chat-bubble">
                  {questions.questions.find(q => q.id === a.questionId)?.text}
                </div>
                <div className="chat-bubble answer">
                  {a.skipped ? "Skipped" : a.answer}
                </div>
              </div>
            ))}
            {typing ? (
              <div className="chat-bubble" role="status" aria-label="Typing">
                •••
              </div>
            ) : q ? (
              <>
                <div ref={activeQuestion} className="chat-bubble">
                  {q.text}
                </div>
                <div className="intake-chips">
                  {options.map(o => {
                    const group = q.fills?.parse;
                    const selected =
                      group && ["tools", "teams", "pains"].includes(group)
                        ? c[group as "tools" | "teams" | "pains"].includes(
                            vocab[group as "tools" | "teams" | "pains"].find(
                              v => v.label === o,
                            )?.id ?? "",
                          )
                        : false;
                    return (
                      <Chip
                        key={o}
                        selected={selected}
                        onClick={() => respond(o)}
                      >
                        {o}
                      </Chip>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="chat-bubble">{questions.closing}</div>
                <Button
                  variant="primary"
                  onClick={() => navigate(`/clients/${c.id}/live`)}
                >
                  Go to live call
                </Button>
              </>
            )}
          </div>
          {q && (
            <form
              className="chat-composer"
              onSubmit={e => {
                e.preventDefault();
                respond(text);
              }}
            >
              <label className="intake-field">
                <span className="sr-only">Your answer</span>
                <input
                  aria-label="Your answer"
                  placeholder="Type your answer…"
                  value={text}
                  onChange={e => setText(e.target.value)}
                  disabled={typing}
                />
              </label>
              <div className="cc-row between">
                <Button
                  variant="ghost"
                  disabled={typing}
                  onClick={() => respond("", true)}
                >
                  Skip
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={typing || !text.trim()}
                >
                  Send answer
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}

/** Tools, teams or pains: shows what is chosen; "Edit" opens every option. */
function ChipGroup({
  group,
  client: c,
  heard,
  flash,
  onChange,
}: {
  group: "tools" | "teams" | "pains";
  client: Client;
  heard: string[];
  flash: boolean;
  onChange: (ids: string[]) => void;
}) {
  const chosen = c[group];
  const [open, setOpen] = useState(chosen.length === 0),
    [find, setFind] = useState("");
  const title =
    group === "pains" ? "Top pains" : group === "tools" ? "Tools" : "Teams";
  const label = (id: string) =>
    vocab[group].find(v => v.id === id)?.label ?? id;
  return (
    <section className={`chip-group ${flash ? "field-flash" : ""}`}>
      <div className="cc-row between">
        <h3>
          {title}
          {group === "pains" && <span className="small muted"> · up to 5</span>}
        </h3>
        <Button
          variant="ghost"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Done" : chosen.length ? "Edit" : "Add"}
        </Button>
      </div>
      <div className="intake-chips">
        {open && group === "tools" && (
          <input
            className="tool-search"
            type="search"
            value={find}
            placeholder={`Search all ${vocab.tools.length} apps Viktor connects to`}
            aria-label="Search apps"
            onChange={e => setFind(e.target.value)}
          />
        )}
        {open
          ? (group === "tools"
              ? find.trim()
                ? vocab.tools
                    .filter(t =>
                      t.label.toLowerCase().includes(find.trim().toLowerCase()),
                    )
                    .slice(0, 30)
                : [
                    ...menuTools,
                    ...vocab.tools.filter(
                      t => chosen.includes(t.id) && !menuTools.includes(t),
                    ),
                  ]
              : vocab[group]
            ).map(v => (
              <Chip
                key={v.id}
                selected={chosen.includes(v.id)}
                disabled={
                  group === "pains" &&
                  chosen.length >= 5 &&
                  !chosen.includes(v.id)
                }
                onClick={() =>
                  onChange(
                    chosen.includes(v.id)
                      ? chosen.filter(id => id !== v.id)
                      : [...chosen, v.id],
                  )
                }
              >
                {group === "pains" && chosen.includes(v.id)
                  ? `${chosen.indexOf(v.id) + 1}. `
                  : ""}
                {v.label}
              </Chip>
            ))
          : chosen.map((id, i) => (
              <Chip key={id} selected>
                {group === "pains" ? `${i + 1}. ` : ""}
                {label(id)}
                {heard.includes(id) && (
                  <Sparkles
                    size={12}
                    className="from-call-icon"
                    aria-label="Heard on the call"
                  />
                )}
              </Chip>
            ))}
        {!open && chosen.some(id => heard.includes(id)) && (
          <span className="small muted from-call">
            <Sparkles size={12} aria-hidden="true" /> heard on the call
          </span>
        )}
        {!open && chosen.length === 0 && (
          <span className="small muted">Nothing yet</span>
        )}
      </div>
    </section>
  );
}

/** Pains grouped into themes across every client, to spot patterns between calls. */
function PainPatterns({ clients }: { clients: Client[] }) {
  const groups = Object.entries(painGroups)
    .map(([group, ids]) => ({
      group,
      clients: clients.filter(c => c.pains.some(p => ids.includes(p))),
      pains: ids.filter(id => clients.some(c => c.pains.includes(id))),
    }))
    .filter(g => g.clients.length)
    .sort((a, b) => b.clients.length - a.clients.length);
  if (!groups.length) return null;
  return (
    <Card className="cc-panel pain-patterns">
      <h2>Pain patterns across your clients</h2>
      <p className="small muted">
        Pains from intakes and calls, grouped into themes. Only you see this.
      </p>
      <ul>
        {groups.map(g => (
          <li key={g.group}>
            <strong>{g.group}</strong>
            <span className="small muted">
              {g.clients.length} {g.clients.length === 1 ? "client" : "clients"}{" "}
              ·{" "}
              {g.pains
                .map(id => vocab.pains.find(p => p.id === id)?.label ?? id)
                .join(", ")}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

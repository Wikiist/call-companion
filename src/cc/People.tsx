import { LockKeyhole, MessageSquare, UsersRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { championPhrases, has, norm, scepticPhrases } from "../engine/engine";
import type { Stance } from "../engine/types";
import { teamLabel, timeLabel } from "./Board";
import { Avatar, Button, Card, Segmented, Tip } from "./kit";
import type { LivePerson } from "./liveStore";
import { isDecisionMaker, useWorkspace } from "./store";
import "./work.css";

const stanceLabel = (s: Stance) => s[0].toUpperCase() + s.slice(1);

export function People() {
  const { clientId } = useParams();
  const { clients, live } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const client = clients.find(c => c.id === clientId);
  const people = live.people.filter(p => p.clientId === clientId);
  const makers = people.filter(p => isDecisionMaker(p.role));
  const others = people.filter(p => !isDecisionMaker(p.role));
  const teams = [...new Set(others.map(p => p.team))];
  const selected =
    people.find(p => p.id === params.get("person")) ?? makers[0] ?? people[0];
  const sessions = live.sessions.filter(s => s.clientId === clientId);
  /** The latest call that holds the quoted line; an earlier call opens read-only on the Live call. */
  const mentionLink = (lineId: string, quote: string) => {
    const holder = sessions
      .filter(s =>
        live.lines.some(
          l => l.sessionId === s.id && l.id === lineId && l.text === quote,
        ),
      )
      .at(-1);
    if (!holder) return null;
    const latest = sessions.at(-1);
    return `/clients/${clientId}/live?line=${lineId}${holder.id === latest?.id ? "" : `&session=${holder.id}`}`;
  };
  if (!client) {
    return (
      <Card className="cc-empty">
        <UsersRound size={32} />
        <h2>Client not found</h2>
        <p>Pick a client to see their people.</p>
        <Link className="cc-button primary" to="/clients">
          Choose a client
        </Link>
      </Card>
    );
  }
  const node = (p: LivePerson) => (
    <Tip key={p.id} label={`${p.name} · ${stanceLabel(p.stance)}`}>
      <button
        type="button"
        className={`cc-button ghost person-node ${selected?.id === p.id ? "selected" : ""}`}
        aria-pressed={selected?.id === p.id}
        aria-label={`${p.name}, ${p.role || "role unknown"}, ${p.stance}${p.spoke ? ", spoke on the call" : ""}`}
        onClick={() => setParams({ person: p.id })}
      >
        <Avatar
          large
          name={p.name}
          stance={p.stance}
          tint={(people.indexOf(p) % 6) + 1}
        />
        <strong>{p.name}</strong>
        <span className="micro">{p.role || "Role unknown"}</span>
        {p.spoke && <MessageSquare size={12} aria-hidden="true" />}
      </button>
    </Tip>
  );
  const mentions = selected
    ? selected.mentions.filter(
        (m, i, all) =>
          all.findIndex(x => x.lineId === m.lineId && x.quote === m.quote) ===
          i,
      )
    : [];
  return (
    <div className="people-screen">
      {!people.length ? (
        <Card className="cc-empty">
          <UsersRound size={32} />
          <h2>No people detected yet</h2>
          <p>Replay the demo call to meet the team as they speak.</p>
          <Link className="cc-button primary" to={`/clients/${clientId}/live`}>
            Go to Live call
          </Link>
        </Card>
      ) : (
        <div className="people-layout">
          <section className="people-map" aria-label="People map">
            <div className="map-heading">
              <h2>
                {people.length} {people.length === 1 ? "person" : "people"}
              </h2>
              <span className="private-note small" role="note">
                <LockKeyhole size={14} />
                Private to you. Don't share this screen with the client.
              </span>
            </div>
            {makers.length > 0 && (
              <section className="decision-makers" aria-label="Decision makers">
                <h3 className="micro muted">Decision makers</h3>
                <div>{makers.map(node)}</div>
              </section>
            )}
            {teams.length > 0 && (
              <div className="team-map" role="group" aria-label="Teams">
                {teams.map(team => (
                  <section
                    key={team}
                    className="team-column"
                    data-team={team}
                    aria-label={teamLabel(team)}
                  >
                    <h3 className="micro muted">{teamLabel(team)}</h3>
                    <div>{others.filter(p => p.team === team).map(node)}</div>
                  </section>
                ))}
              </div>
            )}
            <div
              className="stance-legend"
              role="group"
              aria-label="Stance colours"
            >
              {(["champion", "neutral", "sceptic", "unknown"] as const).map(
                s => (
                  <span key={s}>
                    <i className={s} />
                    {stanceLabel(s)}
                  </span>
                ),
              )}
            </div>
          </section>
          {selected && (
            <Card className="person-panel">
              <div className="cc-row between">
                <Avatar
                  large
                  name={selected.name}
                  stance={selected.stance}
                  tint={(people.indexOf(selected) % 6) + 1}
                />
              </div>
              <header>
                <h2>{selected.name}</h2>
                <p>{selected.role || "Role unknown"}</p>
                <p className="small muted">{teamLabel(selected.team)}</p>
              </header>
              <div className="person-stance">
                <span className="small" id="stance-label">
                  Stance
                </span>
                <Segmented
                  label="Stance"
                  options={["Champion", "Neutral", "Sceptic", "Unknown"]}
                  value={stanceLabel(selected.stance)}
                  onChange={v =>
                    live.editPerson(client.id, selected.id, {
                      stance: v.toLowerCase() as Stance,
                    })
                  }
                />
              </div>
              <StanceEvidence
                lines={live.lines.filter(
                  l =>
                    l.speakerId === selected.id &&
                    sessions.some(x => x.id === l.sessionId),
                )}
                decides={isDecisionMaker(selected.role)}
              />
              {(["gains", "concerns", "nextMove"] as const).map(field => (
                <AutoField
                  key={`${selected.id}-${field}`}
                  label={
                    {
                      gains: "What they gain",
                      concerns: "Concerns",
                      nextMove: "Next move",
                    }[field]
                  }
                  value={selected[field]}
                  onSave={value =>
                    live.editPerson(client.id, selected.id, { [field]: value })
                  }
                />
              ))}
              <section className="person-mentions">
                <h3 className="micro muted">Mentioned on the call</h3>
                {mentions.length ? (
                  mentions.map(m => {
                    const to = mentionLink(m.lineId, m.quote);
                    return (
                      <Button
                        variant="ghost"
                        key={`${m.lineId}-${m.quote}`}
                        disabled={!to}
                        title={
                          to
                            ? "Open this line on the Live call"
                            : "This call's transcript is no longer available"
                        }
                        onClick={() => {
                          if (to) navigate(to);
                        }}
                      >
                        <time>{timeLabel(m.t)}</time>
                        <span>“{m.quote}”</span>
                      </Button>
                    );
                  })
                ) : (
                  <p className="small muted">No mentions yet.</p>
                )}
              </section>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function AutoField({
  label,
  value,
  onSave,
}: {
  label: string;
  value: string;
  onSave: (v: string) => void;
}) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<string | null>(null);
  const save = useRef(onSave);
  save.current = onSave;
  const flush = () => {
    clearTimeout(timer.current);
    if (pending.current !== null) {
      save.current(pending.current);
      pending.current = null;
    }
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: save the last edit when the panel closes
  useEffect(() => () => flush(), []);
  // Engine prefills can change while the field is untouched (for example after another replay).
  useEffect(() => {
    if (
      pending.current === null &&
      document.activeElement?.getAttribute("data-field") !== label
    )
      setText(value);
  }, [value, label]);
  return (
    <label className="person-field small">
      {label}
      <textarea
        data-field={label}
        className="cc-input cc-textarea"
        value={text}
        placeholder={
          label === "Next move"
            ? "For example: send the weekly report draft to Marta first"
            : "Add a private note"
        }
        onBlur={flush}
        onChange={e => {
          setText(e.target.value);
          pending.current = e.target.value;
          clearTimeout(timer.current);
          timer.current = setTimeout(flush, 400);
        }}
      />
    </label>
  );
}

/** The lines that set a stance, so the consultant can see (and trust or change) the guess. */
function StanceEvidence({
  lines,
  decides,
}: {
  lines: { id: string; t: number; text: string }[];
  decides: boolean;
}) {
  const found = lines.flatMap(l => {
    const n = norm(l.text);
    const up = championPhrases.find(p => has(n, p));
    const down = scepticPhrases.find(p => has(n, p));
    return up || down
      ? [
          {
            ...l,
            kind: down ? "sceptic" : "champion",
            phrase: (down ?? up) as string,
          },
        ]
      : [];
  });
  return (
    <section className="stance-evidence">
      <h3 className="micro muted">Why this stance</h3>
      {decides && (
        <p className="small">Decision maker: their yes is needed to start.</p>
      )}
      {found.length ? (
        found.slice(0, 4).map(f => (
          <p key={f.id} className={`small stance-quote ${f.kind}`}>
            <span>
              {f.kind === "sceptic" ? "Sceptic" : "Champion"} · {timeLabel(f.t)}
            </span>
            “{f.text}”
          </p>
        ))
      ) : (
        <p className="small muted">
          Nothing they said points either way yet. Set the stance yourself.
        </p>
      )}
    </section>
  );
}

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, ExternalLink, Mic, Pause, Pin, Play, Square, X } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Avatar, Button, Chip, IconButton, ScoreDots, Segmented } from "./kit";
import { demoCall, useCases, vocab } from "./seed";
import { useWorkspace } from "./store";
import { UseCaseDrawer } from "./LibraryKit";
import type { TranscriptMatch } from "../engine/types";
import "./live.css";

export const clock = (n: number) => `${Math.floor(n / 60)}:${Math.floor(n % 60).toString().padStart(2, "0")}`;
function Highlight({ text, matches }: { text: string; matches: TranscriptMatch[] }) {
  let at = 0; const parts: ReactNode[] = [];
  for (const m of matches) {
    parts.push(text.slice(at, m.start));
    parts.push(<mark className={m.kind === "team" ? "team" : ""} title={(m.refs ?? [m]).map(r => `${r.kind}: ${r.ref}`).join(" · ")} key={`${m.start}-${m.end}`}>{text.slice(m.start, m.end)}</mark>);
    at = m.end;
  }
  parts.push(text.slice(at)); return <>{parts}</>;
}
export function Live() {
  const [search] = useSearchParams();
  const { clientId } = useParams(), { clients, live, suggestions, pin } = useWorkspace(), navigate = useNavigate();
  const client = clients.find(c => c.id === clientId);
  const session = live.sessions.filter(s => s.clientId === clientId).at(-1);
  const lines = live.lines.filter(l => l.sessionId === session?.id);
  const engine = session ? live.engine(session) : null, panel = engine?.panel();
  const [auto, setAuto] = useState(true), [newLines, setNewLines] = useState(false), [flash, setFlash] = useState("");
  const [drawer, setDrawer] = useState<string | null>(null), [expanded, setExpanded] = useState<string | null>(null);
  const transcript = useRef<HTMLDivElement>(null), bottom = useRef<HTMLDivElement>(null), reduce = useReducedMotion();
  const seen = useRef(new Set<string>()), entering = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    if (auto) bottom.current?.scrollIntoView({ block: "end" });
    else if (lines.length) setNewLines(true);
  }, [lines.length, auto]);
  const jump = (id: string) => {
    setAuto(false); setFlash(id);
    document.getElementById(`line-${id}`)?.scrollIntoView({ block: "center", behavior: reduce ? "instant" : "smooth" });
    setTimeout(() => setFlash(""), 900);
  };
  useEffect(() => {
    const id = search.get("line");
    if (!id || !lines.length) return;
    const timer = setTimeout(() => jump(id), 100);
    return () => clearTimeout(timer);
  }, [search, session?.id, lines.length]);
  const work = () => { if (session) { live.propose(session); navigate(`/clients/${clientId}/board`); } };
  const play = () => {
    if (!client) return;
    if (session && session.state !== "stopped") live.update(session, { state: session.state === "running" ? "paused" : "running" });
    else if (!session || window.confirm("Start a new call? The previous transcript stays in history.")) live.start(client.id);
  };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select,[contenteditable=true],button") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === " ") { e.preventDefault(); play(); }
      if (session && ["1", "2", "4"].includes(e.key)) live.update(session, { speed: Number(e.key) as 1 | 2 | 4 });
      if (e.key === "p" && session) {
        const next = panel?.cards.find(c => !suggestions.some(s => s.clientId === clientId && s.useCaseId === c.useCaseId && s.status !== "new"));
        if (next) live.select(session, next.useCaseId, "pinned");
      }
      if (e.key === "w" && panel?.cards.length) work();
    };
    window.addEventListener("keydown", handler); return () => window.removeEventListener("keydown", handler);
  });
  if (!client) return <div className="cc-empty"><h2>Client not found</h2><Button onClick={() => navigate("/clients")}>Choose a client</Button></div>;
  let sequence = 0;
  for (const c of panel?.cards ?? []) if (!seen.current.has(c.useCaseId)) {
    seen.current.add(c.useCaseId); entering.current.set(c.useCaseId, sequence++ * 0.15);
  }
  const running = session?.state === "running", ended = session?.state === "stopped";
  const people = live.people.filter(p => p.clientId === clientId);
  return <div className="live-screen">
    <section className={`live-header ${running ? "running" : ""}`} aria-label="Call controls">
      <div className="live-status"><span className={running ? "live-dot" : "idle-dot"} />{ended ? "Call ended" : session ? running ? "Live" : "Paused" : "Ready"}</div>
      <output className="live-clock" data-testid="call-clock">{clock(session?.callTimeSec ?? 0)}</output>
      <span className="live-source small">Demo call · Northbeam discovery</span>
      {!session || ended ? <Button variant={ended ? "secondary" : "cta"} onClick={play}><Play size={16} />{ended ? "Replay again" : "Replay demo call"}</Button> : <>
        <IconButton label={running ? "Pause" : "Resume"} onClick={play}>{running ? <Pause size={18} /> : <Play size={18} />}</IconButton>
        <Segmented options={["1x", "2x", "4x"]} value={`${session.speed}x`} onChange={s => live.update(session, { speed: Number(s[0]) as 1 | 2 | 4 })} />
        <IconButton label="Stop" onClick={() => live.update(session, { state: "stopped" })}><Square size={16} /></IconButton>
      </>}
      <Button variant="ghost" title="Browser captions are not included in this demo MVP. Use Replay demo call." onClick={() => toast("Browser captions aren't available in this demo. Use Replay demo call instead.")}><Mic size={16} /><span className="captions-label">Start captions</span></Button>
      <Button variant="cta" className="work-cta" disabled={!panel?.cards.length} onClick={work}>Let's get to work<ArrowRight size={16} /></Button>
    </section>
    <output hidden data-testid="replay-timings">{JSON.stringify(live.timing.current)}</output>
    <div className="live-panels">
      <section className="live-panel transcript-panel">
        <header className="live-panel-heading"><h2>Transcript</h2><label className="small muted"><input type="checkbox" checked={auto} onChange={e => { setAuto(e.target.checked); setNewLines(false); }} /> Auto-scroll</label></header>
        <div className="transcript-scroll" ref={transcript} onWheel={e => { if (e.deltaY < 0) setAuto(false); }} onScroll={e => { const el = e.currentTarget; if (el.scrollHeight - el.scrollTop - el.clientHeight > 80 && el.matches(":hover")) setAuto(false); }}>
          {!lines.length ? <div className="live-empty"><div className="live-orb"><Play size={28} /></div><h2>Press Replay demo call</h2><p>The call plays line by line.<br />Suggestions appear on the right as people talk.</p></div> : lines.map(l => {
            const speaker = demoCall.speakers.find(s => s.id === l.speakerId), index = demoCall.speakers.findIndex(s => s.id === l.speakerId);
            return <article id={`line-${l.id}`} key={`${l.sessionId}-${l.id}`} data-line={l.id} className={`transcript-line ${speaker?.isConsultant ? "consultant" : ""} ${flash === l.id ? "flash" : ""}`}>
              <Avatar name={l.speakerLabel} tint={index + 1} />
              <div><div className="transcript-meta"><strong>{l.speakerLabel}</strong><span className="small muted">{speaker?.role}</span><time>{clock(l.t)}</time></div><p><Highlight text={l.text} matches={l.matches} /></p></div>
            </article>;
          })}<div ref={bottom} />
        </div>
        {newLines && !auto && <Button className="new-lines" onClick={() => { setAuto(true); setNewLines(false); }}>New lines ↓</Button>}
        <footer className="people-strip"><span className="micro muted">People</span>{people.map((p, i) => <Button key={p.id} variant="ghost" title={`${p.name} · ${p.role} · ${p.stance}`} onClick={() => navigate(`/clients/${clientId}/people?person=${p.id}`)}><Avatar name={p.name} tint={i % 6 + 1} stance={p.stance} /></Button>)}{!people.length && <span className="small muted">Meet the team as they speak</span>}</footer>
      </section>
      <section className="live-panel suggestions-panel">
        <header className="live-panel-heading"><h2>Suggestions</h2><span className="small muted">{panel ? engine!.ranking().filter(r => !suggestions.some(s => s.sessionId === session?.id && s.useCaseId === r.useCaseId && s.status === "dismissed")).length : 0} fit so far</span></header>
        <div className="suggestions-scroll">
          {session?.stageHint && <div className={`stage-hint ${session.stageHint.stageId !== client.stageId ? "different" : ""}`} data-testid="stage-hint"><Check size={16} /><div>Anna said “{session.stageHint.quote}”: stage {session.stageHint.stageId} fits.{session.stageHint.stageId !== client.stageId && <span> Review this in Intake.</span>}</div></div>}
          <div className="suggestion-list" aria-live="polite">
          {!panel?.cards.length && <div className="suggestions-empty"><h3>Suggestions appear here as the call goes on.</h3><p className="small muted">Only the client's words count. Start from proof.</p><div className="cc-skeleton"><div /><div /><div /></div></div>}
          {panel?.cards.map(r => {
            const u = useCases.find(u => u.id === r.useCaseId)!;
            const selected = suggestions.find(s => s.clientId === clientId && s.useCaseId === r.useCaseId && s.sessionId === session?.id) ?? suggestions.find(s => s.clientId === clientId && s.useCaseId === r.useCaseId && s.status === "pinned");
            const pinned = selected && ["pinned", "proposed", "agreed", "started"].includes(selected.status);
            const ev = r.strongestEvidence, source = lines.find(l => l.id === ev?.lineId);
            return <motion.article key={r.useCaseId} layout="position" data-usecase={r.useCaseId} className={`suggestion-card ${pinned ? "pinned" : ""}`} initial={reduce || document.hidden ? false : { opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, delay: entering.current.get(r.useCaseId) ?? 0, layout: { duration: 0.2, delay: 0 } }} onAnimationComplete={() => entering.current.delete(r.useCaseId)}>
              <div className="suggestion-title"><h3>{u.title}</h3><ScoreDots score={r.score} /></div>
              <div className="suggestion-teams">{u.teams.slice(0, 2).map(t => <Chip key={t}>{vocab.teams.find(v => v.id === t)?.label ?? t}</Chip>)}{pinned && selected.status !== "pinned" && <span className="small muted">On the board</span>}</div>
              {ev ? <button type="button" className="evidence-quote" onClick={() => jump(ev.lineId)}><em>“{ev.quote}”</em><span>{source?.speakerLabel} · {clock(source?.t ?? 0)}</span></button> : <p className="small muted">Pinned from library</p>}
              <div className="evidence-controls">{r.evidence.length > 1 && <Button variant="ghost" className="more-evidence" onClick={() => setExpanded(expanded === r.useCaseId ? null : r.useCaseId)}>{expanded === r.useCaseId ? "Less" : `+${r.evidence.length - 1} more`}</Button>}</div>
              {expanded === r.useCaseId && r.evidence.filter(q => q.lineId !== ev?.lineId).map(q => <button key={q.lineId} type="button" className="evidence-quote" onClick={() => jump(q.lineId)}>{q.quote}</button>)}
              <footer className="suggestion-footer"><div className="proof-caption">{u.proof.stat ? <><strong>{u.proof.stat}</strong><span>{u.proof.customer}</span></> : <span>{u.proof.type === "consultant-idea" ? "Consultant idea · no public proof yet" : "Viktor page"}</span>}</div><div className="suggestion-actions">
                <IconButton label={pinned ? "Unpin" : "Pin"} aria-pressed={!!pinned} onClick={() => live.select(session!, r.useCaseId, pinned ? selected.status === "pinned" ? "new" : selected.status : "pinned")}><Pin size={16} fill={pinned ? "currentColor" : "none"} /></IconButton>
                <IconButton label="Dismiss" onClick={() => { const before = selected?.status ?? "new"; live.select(session!, r.useCaseId, "dismissed"); toast("Suggestion dismissed", { duration: 5000, action: { label: "Undo", onClick: () => live.select(session!, r.useCaseId, before) } }); }}><X size={16} /></IconButton>
                <IconButton label="Open use case" onClick={() => setDrawer(u.id)}><ExternalLink size={16} /></IconButton>
              </div></footer>
            </motion.article>;
          })}
          </div>
          {!!panel?.more.length && <details className="more-fit"><summary>More that fit <span className="small muted">{panel.more.length}</span></summary>{panel.more.map(r => <Button variant="ghost" key={r.useCaseId} onClick={() => setDrawer(r.useCaseId)}>{useCases.find(u => u.id === r.useCaseId)?.title}<ArrowRight size={14} /></Button>)}</details>}
        </div>
      </section>
    </div>
    <UseCaseDrawer item={useCases.find(u => u.id === drawer)} close={() => setDrawer(null)} clientName={client.name} onPin={() => { if(drawer) pin(client.id, drawer); }} />
  </div>;
}

import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Copy } from "@/viktor-icons";
import { toast } from "sonner";
import { Button, Card, Chip, IconButton, Menu, MenuItem, Overlay, StageChip, Tip } from "./kit";
import { type Client, questions, stages, vocab } from "./seed";
import { useWorkspace } from "./store";
import "./intake.css";

const suggestedStage = (n: number | null) => n === null ? undefined : stages.find(s => s.headcountMin !== null && n >= s.headcountMin && (s.headcountMax === null || n <= s.headcountMax));
type Question = typeof questions.questions[number];
function visible(q: Question, c: Client) {
  if (!q.showIf) return true;
  const [rule, value] = q.showIf.split(":");
  if (rule === "empty") { const v = c[value as keyof Client]; return v === null || v === "" || (Array.isArray(v) && !v.length); }
  if (rule === "hasPain") return c.pains.includes(value);
  const [a, b] = value.split("-").map(Number);
  return c.stageId !== null && c.stageId >= a && c.stageId <= b;
}
function Field({ label, value, onSave, number = false, multiline = false }: { label: string; value: string | number | null; onSave: (v: string) => void; number?: boolean; multiline?: boolean }) {
  const [draft, setDraft] = useState(String(value ?? ""));
  useEffect(() => setDraft(String(value ?? "")), [value]);
  const props = { value: draft, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value), onBlur: () => { if (draft !== String(value ?? "")) onSave(draft); } };
  return <label className="intake-field"><span>{label}</span>{multiline ? <textarea rows={6} {...props} /> : <input type={number ? "number" : "text"} min={number ? 0 : undefined} {...props} />}</label>;
}
export function NewClientButton() {
  const [open, setOpen] = useState(false), [name, setName] = useState(""), [headcount, setHeadcount] = useState(""), [industry, setIndustry] = useState("");
  const { save, setActiveId } = useWorkspace(); const navigate = useNavigate();
  return <><Button variant="primary" onClick={() => setOpen(true)}>New client</Button><Overlay open={open} onOpenChange={setOpen} title="New client">
    <form className="cc-stack" onSubmit={e => {
      e.preventDefault(); if (!name.trim()) return;
      const now = new Date().toISOString(), id = crypto.randomUUID();
      save({ id, name: name.trim(), headcount: headcount ? Number(headcount) : null, industry, website: "", country: "", isDemo: false, tools: [], teams: [], pains: [], notes: "", stageId: null, stageConfirmed: false, createdAt: now, updatedAt: now });
      setActiveId(id); setOpen(false); setName(""); setHeadcount(""); setIndustry(""); navigate(`/clients/${id}/intake`);
    }}>
      <label className="intake-field">Name<input required value={name} onChange={e => setName(e.target.value)} /></label>
      <label className="intake-field">Headcount<input type="number" min="0" value={headcount} onChange={e => setHeadcount(e.target.value)} /></label>
      <label className="intake-field">Industry<input value={industry} onChange={e => setIndustry(e.target.value)} /></label>
      <div className="cc-row intake-actions"><Button onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="primary">Create</Button></div>
    </form>
  </Overlay></>;
}
export function Clients() {
  const { clients, remove, setActiveId, reset, live } = useWorkspace(); const navigate = useNavigate();
  const open = (c: Client) => { setActiveId(c.id); navigate(`/clients/${c.id}/${c.stageConfirmed && c.tools.length && c.teams.length && c.pains.length ? "live" : "intake"}`); };
  return <div className="cc-stack"><p className="muted">Pick a client. Start with what matters to them.</p>{clients.length ? <Card className="clients-table"><table><thead><tr>{["Client", "Stage", "Headcount", "Industry", "Last call", ""].map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{clients.map(c => <tr key={c.id} onClick={() => open(c)}>
    <td><button className="client-name" onClick={e => { e.stopPropagation(); open(c); }}>{c.name}</button>{c.isDemo && <span className="cc-demo-tag">Demo client, made up</span>}</td>
    <td>{c.stageId ? <span className="small">{c.stageId} {stages.find(s => s.id === c.stageId)?.name}</span> : <span className="small muted">Not set</span>}</td><td>{c.headcount ?? "—"}</td><td>{c.industry || "—"}</td><td className="small muted">{live.sessions.filter(s => s.clientId === c.id).at(-1) ? new Date(live.sessions.filter(s => s.clientId === c.id).at(-1)!.startedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "No calls yet"}</td><td onClick={e => e.stopPropagation()}><Menu label="Actions"><MenuItem onSelect={() => open(c)}>Open</MenuItem><MenuItem onSelect={() => remove(c.id)}>Delete</MenuItem></Menu></td>
  </tr>)}</tbody></table></Card> : <Card><div className="cc-empty"><h2>No clients yet</h2><p>Create a client to prepare for a call.</p><NewClientButton /><Button variant="ghost" onClick={reset}>Load the demo client</Button></div></Card>}</div>;
}
export function Intake() {
  const { clientId } = useParams(); const { clients } = useWorkspace();
  const client = clients.find(c => c.id === clientId);
  return client ? <IntakeClient key={client.id} client={client} /> : <Card><h2>Client not found</h2><p>Pick a client from Clients.</p></Card>;
}
function IntakeClient({ client: c }: { client: Client }) {
  const { save, answers, answer, saving } = useWorkspace(), navigate = useNavigate();
  const [flash, setFlash] = useState(""), [saved, setSaved] = useState(false), [text, setText] = useState(""), [typing, setTyping] = useState(true);
  const list = useRef<HTMLDivElement>(null), activeQuestion = useRef<HTMLDivElement>(null);
  const history = answers.filter(a => a.clientId === c.id);
  const q = questions.questions.find(q => !history.some(a => a.questionId === q.id) && visible(q, c));
  const suggestion = suggestedStage(c.headcount), stage = stages.find(s => s.id === c.stageId) ?? suggestion;
  useEffect(() => { setTyping(true); const t = setTimeout(() => setTyping(false), 600); return () => clearTimeout(t); }, [q?.id]);
  useEffect(() => { const panel = list.current, active = activeQuestion.current; if (panel) panel.scrollTo({ top: active ? active.offsetTop - panel.offsetTop : panel.scrollHeight, behavior: "instant" }); }, [q?.id, typing, history.length]);
  useEffect(() => { if (!saving) { setSaved(true); const t = setTimeout(() => setSaved(false), 1500); return () => clearTimeout(t); } setSaved(false); }, [saving]);
  const update = (patch: Partial<Client>, field = "") => { save({ ...c, ...patch, updatedAt: new Date().toISOString() }); if (field) { setFlash(field); setTimeout(() => setFlash(""), 600); } };
  const respond = (value: string, skipped = false) => {
    if (!q || (!value.trim() && !skipped)) return;
    let patch: Partial<Client> = {};
    const fills = q.fills;
    if (!skipped && fills) {
      if (fills.parse === "number") {
        const n = value.match(/\d+/);
        patch = n ? { headcount: Number(n[0]) } : { headcount: null, notes: [c.notes, "Founder only"].filter(Boolean).join("\n") };
      } else if (fills.parse === "text") {
        patch = fills.field === "notes" ? { notes: [c.notes, `${q.id}: ${value}`].filter(Boolean).join("\n") } : { [fills.field]: value };
      } else {
        const group = fills.parse as "tools" | "teams" | "pains";
        const lower = value.toLowerCase();
        const ids = vocab[group].filter(v => [v.label, ...v.phrases].some(p => lower.includes(p.toLowerCase()))).map(v => v.id);
        patch = { [group]: [...new Set([...c[group], ...ids])].slice(0, group === "pains" ? 5 : undefined) };
      }
      update(patch, fills.field);
    }
    answer({ id: crypto.randomUUID(), clientId: c.id, questionId: q.id, answer: value, skipped, createdAt: new Date().toISOString() }); setText("");
  };
  const options = q?.options.length ? q.options : q?.fills && ["tools", "teams", "pains"].includes(q.fills.parse) ? vocab[q.fills.parse as "tools" | "teams" | "pains"].map(v => v.label) : [];
  return <div className="intake-page">
    <section className="intake-stage-band" aria-label="Company stage"><div className="intake-track">{stages.map(s => <Tip key={s.id} label={s.id < 4 ? "Pick from what the founder tells you" : s.size}><div className={s.id === suggestion?.id ? "stage-suggestion" : ""}><StageChip id={s.id} name={s.name} state={c.stageId === s.id ? (c.stageConfirmed ? "confirmed" : "selected") : suggestion?.id === s.id ? "suggested" : c.stageId && s.id < c.stageId ? "passed" : "default"} onClick={() => update({ stageId: s.id, stageConfirmed: true })} /></div></Tip>)}</div>
      <p className="small muted stage-caption">{suggestion ? `Suggested from headcount: stage ${suggestion.id} · ${suggestion.name}${c.stageConfirmed ? " · Confirmed stage " + c.stageId : " · Click a stage to confirm"}` : "Pick a stage from what the founder tells you."}</p>
      {stage && <Card className="cc-panel stage-details"><div className="cc-row between"><h2>Stage {stage.id} · {stage.name}</h2><span className="small muted">{stage.size}</span></div><div className="stage-columns"><div><p className="micro muted">What usually blocks them</p><p>{stage.blockers}</p></div><div><p className="micro muted">What they need most</p><p>{stage.needs}</p></div></div><p><span className="micro muted">How to talk about value</span><br />{stage.valueFraming}</p><div><p className="micro muted">Open with</p>{stage.openingQuestions.map(t => <div className="opening-question" key={t}><span>{t}</span><IconButton label={`Copy question: ${t}`} onClick={() => navigator.clipboard.writeText(t).then(() => toast("Copied")).catch(() => toast("Couldn't copy. Try again."))}><Copy size={18} /></IconButton></div>)}</div></Card>}
    </section>
    <div className="intake-columns"><Card className="cc-panel profile-panel"><div className="cc-row between"><h2>Client profile</h2><span className="small muted" role="status">{saving ? "Saving…" : saved ? "Saved" : "Autosaves on blur"}</span></div>
      <section className="cc-stack"><h3>Company</h3><div className="company-grid">{(["name", "headcount", "industry", "website", "country"] as const).map(f => <div key={f} className={flash === f ? "field-flash" : ""}><Field label={f === "name" ? "Company name" : f === "website" ? "Website (optional)" : f[0].toUpperCase() + f.slice(1)} value={c[f]} number={f === "headcount"} onSave={v => update({ [f]: f === "headcount" ? v === "" ? null : Math.max(0, Number(v)) : v.trim() || (f === "name" ? c.name : "") })} /></div>)}</div></section>
      {(["tools", "teams", "pains"] as const).map(group => <section key={group} className={flash === group ? "field-flash" : ""}><h3>{group === "pains" ? "Top pains · pick up to 5" : group[0].toUpperCase() + group.slice(1)}</h3><div className="intake-chips">{vocab[group].map(v => <Chip key={v.id} selected={c[group].includes(v.id)} disabled={group === "pains" && c.pains.length >= 5 && !c.pains.includes(v.id)} onClick={() => update({ [group]: c[group].includes(v.id) ? c[group].filter(id => id !== v.id) : [...c[group], v.id] })}>{group === "pains" && c.pains.includes(v.id) ? `${c.pains.indexOf(v.id) + 1}. ` : ""}{v.label}</Chip>)}</div></section>)}
      <div className={flash === "notes" ? "field-flash" : ""}><Field label="Notes" multiline value={c.notes} onSave={notes => update({ notes })} /></div>
    </Card>
    <Card className="cc-panel intake-chat"><div><h2>Intake chat</h2><p className="small muted">Guided questions. Answers fill the profile.</p></div><div className="chat-messages" ref={list} aria-live="polite">{history.map(a => <div className="chat-pair" key={a.id}><div className="chat-bubble">{questions.questions.find(q => q.id === a.questionId)?.text}</div><div className="chat-bubble answer">{a.skipped ? "Skipped" : a.answer}</div></div>)}{typing ? <div className="chat-bubble" aria-label="Typing">•••</div> : q ? <><div ref={activeQuestion} className="chat-bubble">{q.text}</div><div className="intake-chips">{options.map(o => { const group = q.fills?.parse; const selected = group && ["tools", "teams", "pains"].includes(group) ? c[group as "tools" | "teams" | "pains"].includes(vocab[group as "tools" | "teams" | "pains"].find(v => v.label === o)?.id ?? "") : false; return <Chip key={o} selected={selected} onClick={() => respond(o)}>{o}</Chip>; })}</div></> : <><div className="chat-bubble">{questions.closing}</div><Button variant="primary" onClick={() => navigate(`/clients/${c.id}/live`)}>Go to live call</Button></>}</div>{q && <form className="chat-composer" onSubmit={e => { e.preventDefault(); respond(text); }}><label className="intake-field"><span className="sr-only">Your answer</span><input aria-label="Your answer" placeholder="Type your answer…" value={text} onChange={e => setText(e.target.value)} disabled={typing} /></label><div className="cc-row between"><Button variant="ghost" disabled={typing} onClick={() => respond("", true)}>Skip</Button><Button type="submit" variant="primary" disabled={typing || !text.trim()}>Send answer</Button></div></form>}</Card></div>
  </div>;
}

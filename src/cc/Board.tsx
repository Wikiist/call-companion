import { useState } from "react";
import { useParams, Link } from "react-router";
import { BriefcaseBusiness, ChevronDown, Copy, Printer } from "lucide-react";
import { toast } from "sonner";
import { fillDrafts } from "../engine/engine";
import type { EngineClient, UseCase } from "../engine/types";
import type { LiveSuggestion } from "./liveStore";
import { Button, Card, Chip, DraftBlock, Menu, MenuItem } from "./kit";
import { useCases, vocab } from "./seed";
import { useWorkspace } from "./store";
import "./work.css";

const statuses = ["proposed", "agreed", "started"] as const;
export const teamLabel = (id: string) => vocab.teams.find(t => t.id === id)?.label ?? "Other";
export const timeLabel = (n: number) => `${Math.floor(n / 60)}:${Math.floor(n % 60).toString().padStart(2, "0")}`;
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); toast("Copied"); }
  catch { toast("Couldn't copy. Try again."); }
}
export function Board() {
  const { clientId } = useParams(), { clients, suggestions, live } = useWorkspace();
  const client = clients.find(c => c.id === clientId);
  const session = live.sessions.filter(s => s.clientId === clientId).at(-1);
  const cards = suggestions.filter(s => s.clientId === clientId && statuses.includes(s.status as typeof statuses[number])).sort((a,b) => (a.boardOrder ?? 0) - (b.boardOrder ?? 0));
  if (!client) return <Card><p>Client not found. Pick a client to open their board.</p></Card>;
  const teams = [...new Set(cards.flatMap(s => useCases.find(u => u.id === s.useCaseId)?.teams ?? []))];
  return <div className="work-screen">
    <div className="work-actions"><Button disabled={!cards.length} onClick={() => void copyText(`*${client.name} — proposed work*\n${cards.filter(s=>s.status==="proposed").map(s=>{const u=useCases.find(u=>u.id===s.useCaseId)!; return `• *${u.title}* — ${live.people.find(p=>p.clientId===clientId&&p.id===s.ownerPersonId)?.name??"Team"}\n  ${u.firstStep}`;}).join("\n")}`)}><Copy size={16}/>Copy as Slack message</Button><Button onClick={() => window.print()}><Printer size={16}/>Print</Button></div>
    <Card className="board-summary"><div className="board-total">{cards.length}</div><div><h2>use cases ready to start</h2><p className="small muted">Listen first. Agree on a small first step.</p></div><div className="summary-teams">{teams.map(t=><Chip key={t}>{teamLabel(t)}</Chip>)}</div><p className="small muted summary-date">{session ? <>Built from the call on {new Date(session.startedAt).toLocaleDateString("en-GB", {day:"numeric",month:"short"})}<br/>{timeLabel(session.callTimeSec)} of conversation</> : "Pin a use case to get started"}</p></Card>
    {!cards.length ? <Card className="cc-empty"><BriefcaseBusiness size={32}/><h2>Nothing here yet</h2><p>Pin suggestions on the Live call, then press Let's get to work.</p><Link className="cc-button primary" to={`/clients/${clientId}/live`}>Go to Live call</Link></Card> :
    <div className="board-columns">{statuses.map(status=><section className="board-column" key={status} aria-label={status}><header><h3>{status[0].toUpperCase()+status.slice(1)}</h3><Chip>{cards.filter(s=>s.status===status).length}</Chip></header>{cards.filter(s=>s.status===status).map(s=><WorkCard key={s.id} suggestion={s} client={client as EngineClient}/>)}{!cards.some(s=>s.status===status)&&<p className="column-empty small muted">Move a card here when you're ready.</p>}</section>)}</div>}
  </div>;
}
function WorkCard({suggestion:s,client}:{suggestion:LiveSuggestion;client:EngineClient}) {
  const {live}=useWorkspace(), [open,setOpen]=useState(false);
  const u=useCases.find(u=>u.id===s.useCaseId)!;
  const people=live.people.filter(p=>p.clientId===client.id), owner=people.find(p=>p.id===s.ownerPersonId);
  const session=live.sessions.filter(x=>x.clientId===client.id).at(-1);
  const ranked=session?live.engine(session).ranking().find(r=>r.useCaseId===s.useCaseId):null;
  const quote=ranked?.strongestEvidence ?? s.evidence[0];
  const drafts={...fillDrafts({client,vocab},u as UseCase,owner??null),...s.draftEdits};
  const update=(patch:Partial<LiveSuggestion>)=>live.editSuggestion(s.id,patch);
  return <article className="work-card" data-usecase={s.useCaseId}>
    <h3>{u.title}</h3><div className="work-card-meta"><Chip>{teamLabel(u.teams[0])}</Chip><Menu label={<>Owner: {owner?.name??"Team"}</>}>{people.map(p=><MenuItem key={p.id} onSelect={()=>update({ownerPersonId:p.id})}>{p.name}</MenuItem>)}</Menu></div>
    <blockquote>{quote?<>“{quote.quote}”<cite>{ranked?.ownerPersonId?people.find(p=>p.id===ranked.ownerPersonId)?.name:"From the call"}</cite></>:<>Pinned from library</>}</blockquote>
    <div className="work-card-controls"><Button variant="ghost" aria-expanded={open} onClick={()=>setOpen(!open)}><ChevronDown size={16}/>{open?"Hide drafts":"Show drafts"}</Button><Menu label="Move">{statuses.filter(status=>status!==s.status).map(status=><MenuItem key={status} onSelect={()=>update({status})}>Move to {status[0].toUpperCase()+status.slice(1)}</MenuItem>)}</Menu></div>
    <div className={`work-drafts ${open?"expanded":""}`}>{(Object.keys(drafts) as (keyof typeof drafts)[]).map(key=><EditableDraft key={key} label={{viktorPrompt:"Prompt for Viktor",skillOutline:"Skill outline",slackIntro:"Slack intro"}[key]} text={drafts[key]} onSave={text=>update({draftEdits:{...s.draftEdits,[key]:text}})}/>)}</div>
    <footer className="work-proof">{u.proof.type==="consultant-idea"?<span className="cc-proof consultant-idea">Consultant idea</span>:<><p className="small"><strong>{u.proof.stat}</strong>{u.proof.customer&&<> · {u.proof.customer}</>}</p><a href={u.proof.url??undefined} target="_blank" rel="noreferrer" className="small">Read on viktor.com ↗</a></>}</footer>
  </article>;
}
function EditableDraft({label,text,onSave}:{label:string;text:string;onSave:(text:string)=>void}) {
  const [editing,setEditing]=useState(false),[value,setValue]=useState(text);
  return <div className="editable-draft">{editing?<div className="cc-inset"><label className="micro">{label}<textarea aria-label={`Edit ${label}`} className="cc-input cc-textarea" value={value} onChange={e=>setValue(e.target.value)}/></label><Button onClick={()=>{onSave(value);setEditing(false);toast("Draft saved");}}>Save draft</Button><Button variant="ghost" onClick={()=>setEditing(false)}>Cancel</Button></div>:<><DraftBlock label={label} text={text}/><Button className="draft-edit" variant="ghost" aria-label={`Edit ${label}`} onClick={()=>{setValue(text);setEditing(true);}}>Edit</Button></>}</div>;
}

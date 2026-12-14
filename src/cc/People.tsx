import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { LockKeyhole, MessageSquare, UsersRound } from "lucide-react";
import { Avatar, Button, Card, Chip, Segmented } from "./kit";
import type { PersonDraft, Stance } from "../engine/types";
import { useWorkspace } from "./store";
import { teamLabel, timeLabel } from "./Board";
import "./work.css";

export function People() {
  const {clientId}=useParams(),{live,saving}=useWorkspace(),[params,setParams]=useSearchParams(), navigate=useNavigate();
  const people=live.people.filter(p=>p.clientId===clientId);
  const decision=(p:PersonDraft)=>/\b(CEO|COO|CFO|founder|owner|director|head)\b/i.test(p.role);
  const makers=people.filter(decision), teams=[...new Set(people.filter(p=>!decision(p)).map(p=>p.team))];
  const selected=people.find(p=>p.id===params.get("person"))??makers[0]??people[0];
  const node=(p:PersonDraft)=><Button key={p.id} variant="ghost" className={`person-node ${selected?.id===p.id?"selected":""}`} onClick={()=>setParams({person:p.id})} title={`${p.name} · ${p.stance}`}><Avatar large name={p.name} stance={p.stance} tint={people.indexOf(p)%6+1}/><strong>{p.name}</strong><span className="micro muted">{p.role}</span>{p.spoke&&<MessageSquare size={12} aria-label="Spoke on the call"/>}</Button>;
  return <div className="people-screen"><div className="private-banner"><LockKeyhole size={18}/><strong>Private: for you only. Never share this screen with the client.</strong></div>
    {!people.length?<Card className="cc-empty"><UsersRound size={32}/><h2>No people detected yet</h2><p>Replay the demo call to meet the team.</p><Link className="cc-button primary" to={`/clients/${clientId}/live`}>Go to Live call</Link></Card>:<div className="people-layout">
      <section className="people-map"><div className="map-heading"><h2>The people behind the work</h2><Chip>{people.length} people</Chip></div><section className="decision-makers"><h3 className="micro muted">Decision makers</h3><div>{makers.map(node)}</div></section>
      <div className="team-map" tabIndex={0} aria-label="Teams, scroll to explore">{teams.map(team=><section key={team} className="team-column" data-team={team}><h3 className="micro muted">{teamLabel(team)}</h3><div>{people.filter(p=>!decision(p)&&p.team===team).map(node)}</div></section>)}</div>
      <div className="stance-legend">{["champion","neutral","sceptic","unknown"].map(s=><span key={s}><i className={s}/>{s[0].toUpperCase()+s.slice(1)}</span>)}</div><p className="small muted">A working picture from the call. Your edits stay private.</p></section>
      {selected&&<Card className="person-panel"><div className="cc-row between"><Avatar large name={selected.name} stance={selected.stance}/><span className="small muted" role="status">{saving?"Saving…":"Saved"}</span></div><header><h2>{selected.name}</h2><p>{selected.role}</p><p className="small muted">{teamLabel(selected.team)}</p></header><label className="small">Stance</label><Segmented options={["Champion","Neutral","Sceptic","Unknown"]} value={selected.stance[0].toUpperCase()+selected.stance.slice(1)} onChange={v=>live.editPerson(clientId!,selected.id,{stance:v.toLowerCase() as Stance})}/>
      {(["gains","concerns","nextMove"] as const).map(field=><AutoField key={`${selected.id}-${field}`} label={{gains:"What they gain",concerns:"Concerns",nextMove:"Next move"}[field]} value={selected[field]} onSave={value=>live.editPerson(clientId!,selected.id,{[field]:value})}/>)}
      <section className="person-mentions"><h3 className="micro muted">Mentioned on the call</h3>{selected.mentions.length?selected.mentions.map((m,i)=><Button variant="ghost" key={`${m.lineId}-${i}`} onClick={()=>navigate(`/clients/${clientId}/live?line=${m.lineId}`)}><time>{timeLabel(m.t)}</time><span>“{m.quote}”</span></Button>):<p className="small muted">No mentions yet.</p>}</section></Card>}
    </div>}
  </div>;
}
function AutoField({label,value,onSave}:{label:string;value:string;onSave:(v:string)=>void}) {
  const [text,setText]=useState(value), timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined), pending=useRef<string|null>(null), save=useRef(onSave);save.current=onSave;
  const flush=()=>{clearTimeout(timer.current);if(pending.current!==null){save.current(pending.current);pending.current=null;}};
  useEffect(()=>()=>flush(),[]);
  return <label className="person-field small">{label}<textarea className="cc-input cc-textarea" value={text} placeholder={label==="Next move"?"For example: send the weekly report draft to Marta first":"Add a private note"} onBlur={flush} onChange={e=>{setText(e.target.value);pending.current=e.target.value;clearTimeout(timer.current);timer.current=setTimeout(flush,400);}}/></label>;
}

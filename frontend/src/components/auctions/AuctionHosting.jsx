import React, {useState} from 'react';
import {Link} from 'react-router-dom';
import {Button, Field, Select, Feedback, Stat, Badge, date, useAction, useData, money} from './AuctionUI';
import {CategoryBadge, categoryOf} from './AuctionBudget';

export function Capacity({hosting, seller=false}) {
  if(!hosting) return null;
  const total=hosting.platformLimit??3, used=hosting.platformLive??0;
  return <div className="auc-host-capacity">
    {seller&&<div className="auc-capacity-block"><span>Your live rooms</span><strong>{hosting.sellerLive??0} / {hosting.sellerLimit??1}</strong><progress aria-label="Seller room capacity" max={hosting.sellerLimit??1} value={hosting.sellerLive??0}/><small>{Math.max(0,(hosting.sellerLimit??1)-(hosting.sellerLive??0))} available · {hosting.approvedLimit??1} approved</small></div>}
    <div className="auc-capacity-block"><span>Marketplace live rooms</span><strong>{used} / {total}</strong><progress aria-label="Marketplace room capacity" max={total} value={used}/><small>{Math.max(0,total-used)} slots available, including practice rooms</small></div>
  </div>;
}
export function HostingSettings({settings,hosting,refresh}) {
  const [limit,setLimit]=useState(settings.platformLiveLimit??3), a=useAction(refresh);
  return <form className="auc-panel" onSubmit={e=>{e.preventDefault();a.act('/admin/hosting',{platformLiveLimit:limit,revision:settings.revision},'PUT');}}>
    <h3>Live hosting capacity</h3><Capacity hosting={hosting}/><p>Set the total number of rooms that may be live at once. Start with three on your current hosting plan; raise the limit only after checking performance. All auction categories share this allowance.</p>
    <Field label="Marketplace maximum concurrent live rooms" type="number" min="1" max="20" required value={limit} onChange={e=>setLimit(e.target.value)}/>
    <Feedback error={a.error} message={a.message}/><Button type="submit" disabled={a.busy}>Save hosting capacity</Button>
  </form>;
}
export function SellerHosting({hosting,refresh}) {
  const a=useAction(refresh);
  return <section className="auc-panel"><h3>Hosting mode</h3><Capacity hosting={hosting} seller/>
    <Select label="Your hosting preference" value={hosting?.preference||'approved'} onChange={e=>a.act('/seller/hosting',{preference:e.target.value},'PUT')} disabled={a.busy}>
      <option value="single">Single live auction at a time</option><option value="approved">Use my approved live room allowance</option>
    </Select><p className="auc-note">Admin approves your maximum. Each live room needs its own video and operator. You may prepare future auctions regardless of available live slots.</p><Feedback error={a.error} message={a.message}/>
  </section>;
}
const states=['All','Live','Scheduled','Ended','Cancelled'];
export function RoomManager({rooms=[],selected,onSelect,counts,assigned=false,studioLink=false}) {
  const [filter,setFilter]=useState('All'), [query,setQuery]=useState('');
  const sorted=[...rooms].sort((a,b)=>Number(b.status==='Live')-Number(a.status==='Live')||Number(b.status==='Scheduled')-Number(a.status==='Scheduled')||(a.status==='Scheduled'&&b.status==='Scheduled'?new Date(a.scheduledAt)-new Date(b.scheduledAt):0));
  const rows=sorted.filter(r=>(filter==='All'||r.status===filter)&&[r.title,r.sellerName,categoryOf(r)].join(' ').toLowerCase().includes(query.toLowerCase()));
  const count=status=>counts?.[status]??rooms.filter(r=>r.status===status).length;
  return <div className="auc-room-manager">
    {!assigned&&<div className="auc-room-stats">{states.slice(1).map(s=><Stat key={s} label={s} value={count(s)}/>)}</div>}
    <div className="auc-room-filter"><Select label="Room status" value={filter} onChange={e=>setFilter(e.target.value)}>{states.map(s=><option key={s}>{s}</option>)}</Select><Field label="Find an auction" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search title or seller"/></div>
    <div className="auc-room-cards">{rows.map(r=>{const lot=r.lots?.find(l=>String(l._id)===String(r.activeLot));return <article key={r._id} className={`auc-room-card ${selected===r._id?'is-selected':''}`}>
      <div className="auc-line"><CategoryBadge category={categoryOf(r)}/><Badge>{r.status}</Badge></div>{r.awaitingActivation&&<small className="auc-note">Private draft · awaiting live activation</small>}<h4>{r.title}</h4>{r.sellerName&&<small>{r.sellerName}</small>}<small>{date(r.scheduledAt)} · {r.plannedDurationMinutes??60} min planned</small>
      <p>{lot?`${lot.name} · ${money(lot.currentCents??lot.startCents)}`:`${r.lots?.filter(l=>!l.rerunOf).length??0} products · ${r.videoId?'Video assigned':'No video assigned'}`}</p>
      <Button kind={selected===r._id?'primary':'ghost'} onClick={()=>onSelect(r._id)}>{selected===r._id?'Selected room':'Manage room'}</Button>
      {studioLink&&['Live','Scheduled'].includes(r.status)&&<Link className="auc-room-tab-link" to={`/auction-hub/studio?room=${encodeURIComponent(r._id)}`} target="_blank" rel="noreferrer">Open controls in new tab ↗</Link>}
    </article>;})}</div>
    {!rows.length&&<p className="auc-note">No rooms match this selection.</p>}
  </div>;
}
export function RoomTeam({room,refresh}) {
  const team=useData(`/rooms/${room._id}/team`), [handle,setHandle]=useState(''), [role,setRole]=useState('operator');
  const a=useAction(async()=>{await team.refresh();await refresh?.();});
  const change=(action,h)=>a.act(`/rooms/${room._id}/moderate`,{action,handle:h});
  return <section className="auc-panel auc-room-team"><h4>Room team</h4><p>Assign a registered auction username. Operators may start the stream and control lots and timers. Moderators manage chat. Team members cannot bid in this room or access seller finances.</p>
    <form className="auc-form-grid" onSubmit={async e=>{e.preventDefault();if(await change(role,handle.trim()))setHandle('');}}>
      <Field label="Staff auction username" required value={handle} onChange={e=>setHandle(e.target.value)}/><Select label="Room staff role" value={role} onChange={e=>setRole(e.target.value)}><option value="operator">Room operator</option><option value="moderator">Chat moderator</option></Select>
      <Button type="submit" disabled={a.busy||!handle.trim()}>Assign to this room</Button>
    </form>
    {team.loading&&<p>Loading team…</p>}{['operators','moderators'].map(k=><div key={k}><h5>{k==='operators'?'Operators':'Moderators'}</h5>{team.data?.[k]?.length?team.data[k].map(w=><div className="auc-line" key={w._id}><span>@{w.handle}</span><Button kind="ghost" disabled={a.busy} onClick={()=>change(k==='operators'?'removeOperator':'removeModerator',w.handle)}>Remove access</Button></div>):<small>None assigned.</small>}</div>)}
    <Feedback error={a.error||team.error} message={a.message}/>
  </section>;
}

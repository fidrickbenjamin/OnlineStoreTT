import React,{useState} from 'react';
import {Link} from 'react-router-dom';
import {useSelector} from 'react-redux';
import {Shell,useData,Feedback,Badge,Photo,date,money,Button} from './AuctionUI';
import {categoryOf,CategoryBadge,roomLink} from './AuctionBudget';
export default function AuctionHub(){
  const {isAuthenticated}=useSelector(s=>s.auth||{}),[category,setCategory]=useState('all');
  const {data,error,loading}=useData('/rooms',7000),cfg=useData('/config',15000),wallet=useData(isAuthenticated?'/wallet':null);
  const approved=wallet.data?.budgets?.practiceAllowed,practice=useData(category==='practice'&&approved?'/practice/rooms':null,4000);
  const rooms=category==='practice'?practice.data?.rooms||[]:(data?.rooms||[]).filter(r=>category==='all'||categoryOf(r)===category);
  const live=rooms.filter(r=>r.status==='Live'),upcoming=rooms.filter(r=>r.status==='Scheduled'),ended=rooms.filter(r=>r.status==='Ended');
  return <Shell title="Bid live. Discover something new." subtitle="Watch local sellers, compete for unique finds and arrange collection or delivery across Dominica.">
    <section className="auc-hero"><div><span className="auc-eyebrow">The live marketplace</span><h2>Going once.<br/>Going twice.</h2><p>One community. Real sellers. Real-time auctions.</p><Link className="auc-button primary" to="/me/auctions">My auction wallet</Link><Link className="auc-button ghost" to="/auction-hub/studio">Become a seller</Link></div><i aria-hidden="true" className="bi bi-hammer"/></section>
    <div className="auc-category-grid"><button type="button" aria-pressed={category==='secure'} className={`auc-category-card secure ${category==='secure'?'selected':''}`} onClick={()=>setCategory('secure')}><CategoryBadge category="secure"/><h3>Bid with verified funds</h3><p>Reusable deposit and verified wallet balance.</p><small>{cfg.data?.enabled?'Participation open':'Currently paused'}</small></button><button type="button" aria-pressed={category==='open'} className={`auc-category-card open ${category==='open'?'selected':''}`} onClick={()=>setCategory('open')}><CategoryBadge category="open"/><h3>Bid now, pay if you win</h3><p>No upfront deposit. Declare a responsible spending limit.</p><small>{cfg.data?.openEnabled?'Participation open':'Currently paused'}</small></button></div>
    <div className="auc-tabs"><Button kind={category==='all'?'primary':'ghost'} onClick={()=>setCategory('all')}>All public auctions</Button>{approved&&<Button kind={category==='practice'?'primary':'ghost'} onClick={()=>setCategory('practice')}>Private practice</Button>}</div>
    {category==='practice'&&<p className="auc-note">Private simulation for approved test accounts; there are no actual payments or deliveries.</p>}
    {cfg.data&&!cfg.data.enabled&&!cfg.data.openEnabled&&category!=='practice'&&<div className="auc-note">Public participation is currently paused. You can browse scheduled auctions.</div>}
    <Feedback error={category==='practice'?practice.error:error||cfg.error}/>{loading&&<p role="status">Loading auctions…</p>}
    {[['Live now',live],['Upcoming auctions',upcoming],['Recently ended',ended]].map(([label,rows])=><section className="auc-section" key={label}><h2>{label} <small>{rows.length}</small></h2>{!rows.length?<p className="auc-empty">No auctions to display yet.</p>:<div className="auc-grid">{rows.map(r=><Link key={r._id} to={roomLink(r)} className="auc-event"><div className="auc-event-photo"><Photo src={r.lots.find(l=>String(l._id)===String(r.activeLot))?.image||r.lots[0]?.image}/><Badge>{r.status}</Badge></div><div><CategoryBadge category={categoryOf(r)}/><h3>{r.title}</h3><p>{r.sellerName} · {r.community}</p><small>{date(r.scheduledAt)} · {r.lots.filter(l=>!l.rerunOf).length} lots</small>{r.status==='Live'&&<p className="auc-price">Join live auction →</p>}{r.status==='Scheduled'&&<p>From {money(r.lots[0]?.startCents)}</p>}</div></Link>)}</div>}</section>)}
  </Shell>;
}

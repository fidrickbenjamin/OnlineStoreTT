import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Shell, useData, useAction, request, Field, TextArea, Community, Button, Feedback, Select, Photo, Badge, Stat, money, date } from './AuctionUI';
import {categoryOf,CategoryBadge,categoryEnabled,roomLink} from './AuctionBudget';
import { SellerHosting, RoomManager, RoomTeam } from './AuctionHosting';
import { useLiveRoom } from './AuctionRoom';
import { compressBankReceipt } from '../payments/mobankingApi';
const auctionChoices=[
  ['secure','Secure Auction — verified deposit'],
  ['open','Open Auction — payment after winning'],
  ['practice','Private Practice Auction — simulated']
];
const approvedFor=(seller,category)=>seller?.status==='Approved'&&(category==='secure'?seller.secureAllowed!==false:category==='open'?seller.openAllowed===true:seller.practiceAllowed===true);
const liveEnabled=(cfg,category)=>cfg?.hubEnabled!==false&&!!categoryEnabled(cfg,category);
const newLot = () => ({
  name: '',
  description: '',
  condition: 'New',
  image: '',
  start: '10',
  increment: '5',
  reserve: '',
  duration: '30',
  antiSnipe: true,
  maxExtensions: '5'
});
function LotForm({
  lot,
  edit,
  remove
}) {
  const [photoBusy, setPhotoBusy] = useState(false),
    [photoError, setPhotoError] = useState('');
  return <fieldset className="auc-lot-form"><legend>Product details</legend><div className="auc-form-grid"><Field label="Item name" value={lot.name} required onChange={e => edit('name', e.target.value)} /><Field label="Condition / warranty" value={lot.condition} required onChange={e => edit('condition', e.target.value)} /><Field label="Product image (HTTPS URL)" type="url" value={lot.image} onChange={e => edit('image', e.target.value)} /><Field label="Or upload a product photo"><input type="file" accept="image/png,image/jpeg,image/webp" disabled={photoBusy} onChange={async e => {
          const file = e.target.files?.[0];
          if (!file) return;
          setPhotoBusy(true);
          setPhotoError('');
          try {
            const result = await request('/photos', {
              image: await compressBankReceipt(file)
            });
            edit('image', result.url);
          } catch (err) {
            setPhotoError(err.message);
          } finally {
            setPhotoBusy(false);
          }
        }} />{photoBusy && <small>Uploading…</small>}{photoError && <small role="alert">{photoError}</small>}</Field><Field label="Starting price (XCD)" type="number" min="1" step="0.01" value={lot.start} required onChange={e => edit('start', e.target.value)} /><Field label="Bid increment (XCD)" type="number" min="0.01" step="0.01" value={lot.increment} required onChange={e => edit('increment', e.target.value)} /><Field label="Reserve price (optional)" type="number" min="1" step="0.01" value={lot.reserve} onChange={e => edit('reserve', e.target.value)} /><Field label="Countdown seconds" type="number" min="10" max="300" value={lot.duration} required onChange={e => edit('duration', e.target.value)} /><Field label="Maximum automatic extensions" type="number" min="0" max="20" value={lot.maxExtensions} required onChange={e => edit('maxExtensions', e.target.value)} /></div><TextArea label="Full product description" required maxLength={1200} value={lot.description} onChange={e => edit('description', e.target.value)} /><label className="auc-check"><input type="checkbox" checked={lot.antiSnipe} onChange={e => edit('antiSnipe', e.target.checked)} /> Extend to 10 seconds after a bid in the last 5 seconds.</label>{remove && <Button kind="danger" onClick={remove}>Remove this item</Button>}</fieldset>;
}
export function HostControls({
  room,
  refresh,
  delegated=false,
  hosting,
  participation
}) {
  const live = useLiveRoom(room._id,categoryOf(room)==='practice',!!room.awaitingActivation),
    r = live.data?.room && live.data.room.revision >= (room.revision??0) ? live.data.room : room,
    l = r.lots.find(l => String(l._id) === String(r.activeLot)),
    a = useAction(refresh),
    [url, setUrl] = useState(room.videoId || ''),
    [seconds, setSeconds] = useState('30'),
    [handle, setHandle] = useState(''),
    [lot, setLot] = useState(newLot),
    [showAdd, setShowAdd] = useState(false),
    [confirmCancel, setConfirmCancel] = useState(false);
  const panel=useRef(null);
  useEffect(()=>{panel.current?.scrollIntoView?.({block:'start',behavior:'auto'});},[]);
  const categoryPaused=participation!=null&&!liveEnabled(participation,categoryOf(r));
  const latestCompleted=r.lots.filter(item=>['Sold','Unsold','Cancelled'].includes(item.state)).sort((a,b)=>new Date(b.finishedAt||0)-new Date(a.finishedAt||0))[0];
  const nextQueued=r.lots.find(item=>item.state==='Queued');
  const canRerun=item=>r.status==='Live'&&!l&&item?.state==='Unsold'&&!item.rerunTo&&r.lots.length<200;
  const capacityFull=hosting && ((hosting.platformLive??0)>=(hosting.platformLimit??3) || (!delegated&&hosting.sellerLimit!=null&&hosting.sellerLive>=hosting.sellerLimit));
  const base = `/rooms/${room._id}`,
    run = (action, fields = {}) => a.act(`${base}/control`, {
      action,
      ...fields
    });
  return <section ref={panel} className="auc-panel auc-host"><div className="auc-line"><h3>{r.title}</h3><CategoryBadge category={categoryOf(r)}/><Badge>{r.status}</Badge></div>{r.awaitingActivation?<p className="auc-note">Private scheduled draft · The viewer room becomes available when you go live after admin enables this category.</p>:<Link to={roomLink(r)} target="_blank" rel="noreferrer">Open viewer room ↗</Link>}<Feedback error={a.error || live.error} message={a.message} />{delegated&&<p className="auc-note">Room operator access · Only controls for this room are available.</p>}{['Scheduled', 'Live'].includes(r.status) && <><form className="auc-inline" onSubmit={e => {
        e.preventDefault();
        run('video', {
          videoId: url
        });
      }}><Field label="YouTube live link or video ID" value={url} onChange={e => setUrl(e.target.value)} required /><Button type="submit" disabled={a.busy}>Save live video</Button></form>{r.status === 'Scheduled' && <><Button disabled={a.busy || capacityFull || categoryPaused || (!r.videoId&&categoryOf(r)!=='practice')} onClick={() => run('start')}>Go live</Button>{categoryPaused&&<p className="auc-note" role="status">Live participation is paused for this category. Ask admin to enable it in Auction Operations → Settings. Your scheduled auction is saved.</p>}{capacityFull&&<p className="auc-note">Live capacity is full. Refresh when a slot becomes available.</p>}{!delegated&&<><Button kind="ghost" onClick={() => setShowAdd(!showAdd)}>Add item</Button>{showAdd && <form onSubmit={async e => {
          e.preventDefault();
          if (await run('addLot', {
            lot
          })) {
            setLot(newLot());
            setShowAdd(false);
          }
        }}><LotForm lot={lot} edit={(k, v) => setLot({
            ...lot,
            [k]: v
          })} /><Button type="submit" disabled={a.busy}>Add to queue</Button></form>}</>}</>}{r.status === 'Live' && <>{l ? <div className="auc-host-active"><h4>{l.name}</h4>{l.attempt>1&&<span className="auc-attempt-label">Rerun · Attempt {l.attempt}</span>}<strong>{money(l.currentCents ?? l.startCents)} · {l.leaderHandle ? `@${l.leaderHandle}` : 'No bids'}</strong><p>{l.state === 'Paused' ? 'Paused' : `${Math.max(0, Math.ceil((new Date(l.endAt).getTime() - live.now) / 1000))} seconds left`}</p><div className="auc-inline"><Button disabled={a.busy} onClick={() => run(l.state === 'Paused' ? 'resume' : 'pause')}>{l.state === 'Paused' ? 'Resume' : 'Pause'} timer</Button><Field label="Extend seconds" type="number" min="5" max="120" value={seconds} onChange={e => setSeconds(e.target.value)} /><Button kind="ghost" disabled={a.busy || l.state === 'Paused'} onClick={() => run('extend', {
              seconds
            })}>Extend time</Button></div></div> : <div className="auc-lot-decision" role="status">
          <span className="auc-eyebrow">Host controls · Between lots</span>
          <h4>{latestCompleted?.state==='Unsold'?'Lot closed without sale':nextQueued?'Ready for the next item':'No queued items'}</h4>
          {latestCompleted?.state==='Unsold'&&<><p><b>{latestCompleted.name}</b> · Attempt {latestCompleted.attempt||1}</p><p>{latestCompleted.leaderHandle?'The reserve price was not reached. Any reserved bidding credits or deposit have been released.':'No bids were placed before the countdown ended.'} No purchase was created.</p></>}
          {canRerun(latestCompleted)&&<p>Start a fresh countdown with the same starting price and bidding rules, or move to another item.</p>}
          {nextQueued&&<p>Next queued item: <b>{nextQueued.name}</b></p>}
          {r.lots.length>=200&&<p>The room has reached its attempt limit. Remaining queued items can still be started.</p>}
          {categoryPaused&&<p className="auc-note">Live participation is paused for this category.</p>}
          <div className="auc-lot-decision-actions">
            {canRerun(latestCompleted)&&<Button disabled={a.busy||categoryPaused} onClick={()=>run('rerunLot',{lot:latestCompleted._id})}>Rerun unsold lot</Button>}
            {nextQueued&&<Button kind={canRerun(latestCompleted)?'ghost':'primary'} disabled={a.busy||categoryPaused} onClick={()=>run('openLot',{lot:nextQueued._id})}>Start next lot</Button>}
            <Button kind="ghost" disabled={a.busy} onClick={()=>run('end')}>End livestream</Button>
          </div>
        </div>}<div className="auc-panel"><h4>Live moderation</h4><Field label="Auction username" value={handle} onChange={e => setHandle(e.target.value)} placeholder="username" /><div className="auc-inline">{[['mute', 'Restrict'], ['unmute', 'Restore']].map(([action, label]) => <Button kind="ghost" key={action} disabled={a.busy || !handle} onClick={() => a.act(`${base}/moderate`, {
              action,
              handle
            })}>{label}</Button>)}</div>{live.data?.chat.map(m => <div className="auc-line" key={m._id}><span>@{m.handle}: {m.message}</span><Button kind="ghost" disabled={a.busy} onClick={() => a.act(`${base}/moderate`, {
              action: 'hide',
              message: m._id
            })}>Hide</Button></div>)}</div></>}</>}{!delegated&&['Scheduled','Live'].includes(r.status)&&<RoomTeam room={r} refresh={refresh}/>}<h4>Product queue</h4>{r.lots.map((item, i) => <div className="auc-queue" key={item._id}><Photo src={item.image} /><div><b>{i + 1}. {item.name}</b><small>{money(item.startCents)} · {item.duration}s{item.attempt>1?` · Attempt ${item.attempt}`:''}{item.rerunTo?' · Rerun started':''}</small></div><Badge>{item.state}</Badge>{r.status === 'Live' && !l && item.state === 'Queued' && <Button disabled={a.busy||categoryPaused} onClick={() => run('openLot', {
        lot: item._id
      })}>Start lot</Button>}{canRerun(item)&&item._id!==latestCompleted?._id&&<Button kind="ghost" disabled={a.busy||categoryPaused} onClick={()=>run('rerunLot',{lot:item._id})}>Rerun lot</Button>}{!delegated && r.status === 'Scheduled' && r.lots.length > 1 && <Button kind="ghost" disabled={a.busy} onClick={() => run('removeLot', {
        lot: item._id
      })}>Remove</Button>}</div>)}{!delegated && ['Scheduled', 'Live'].includes(r.status) && <><label className="auc-check"><input type="checkbox" checked={confirmCancel} onChange={e => setConfirmCancel(e.target.checked)} /> Confirm cancellation (outstanding winning purchases remain).</label><Button kind="danger" disabled={a.busy || !confirmCancel} onClick={() => run('cancel')}>Cancel auction</Button></>}</section>;
}
function SellerBank({
  seller,
  refresh
}) {
  const [v, setV] = useState({
      holder: '',
      account: '',
      kind: 'Savings',
      mobileId: ''
    }),
    a = useAction(refresh);
  return <section className="auc-panel"><h3>Settlement details</h3><p>Payment frequency: {seller.settlementFrequency || 'immediate'}. Admin verifies seller bank details before arranging transfers. Do not enter your PIN or password.</p>{seller.bankSummary && <p>Saved account: {seller.bankSummary.holder} · {seller.bankSummary.account} · {seller.bankSummary.verified ? 'Verified' : 'Awaiting verification'}</p>}<form onSubmit={async e => {
      e.preventDefault();
      if (await a.act('/seller/bank', v, 'PUT')) setV({
        holder: '',
        account: '',
        kind: 'Savings',
        mobileId: ''
      });
    }}><div className="auc-form-grid"><Field label="Account holder" value={v.holder} required onChange={e => setV({
          ...v,
          holder: e.target.value
        })} /><Field label="NBD account number" value={v.account} required onChange={e => setV({
          ...v,
          account: e.target.value
        })} /><Select label="Account type" value={v.kind} onChange={e => setV({
          ...v,
          kind: e.target.value
        })}><option>Savings</option><option>Chequing</option></Select><Field label="Mobile ID (optional)" value={v.mobileId} onChange={e => setV({
          ...v,
          mobileId: e.target.value
        })} /></div><Feedback error={a.error} message={a.message} /><Button type="submit" disabled={a.busy}>Save secure bank details</Button></form></section>;
}
export default function AuctionStudio() {
  const location=useLocation(), initialRoom=new URLSearchParams(location.search).get('room')||'';
  const studio = useData('/studio',30000),
    cfg = useData('/config',15000),
    a = useAction(studio.refresh),
    d = studio.data,
    s = d?.seller,
    [application, setApplication] = useState({
      name: '',
      description: '',
      phone: '',
      community: '',
      pickup: '',
      terms: false
    }),
    [event, setEvent] = useState({
      title: '',
      category: 'secure',
      description: '',
      videoId: '',
      scheduledAt: '',
      plannedDurationMinutes: '60'
    }),
    [lots, setLots] = useState([newLot()]),
    [selected, setSelected] = useState(initialRoom),
    [showCreate, setShowCreate] = useState(false),
    [assigned,setAssigned]=useState(initialRoom),
    [warning,setWarning]=useState(''),
    [salesRoom,setSalesRoom]=useState('all');
  const activeRoom = d?.rooms.find(r => r._id === selected),
    assignedRoom=d?.assignedRooms?.find(r=>r._id===assigned),
    sales = d?.purchases || [];
  const allowedCategories=auctionChoices.filter(([category])=>approvedFor(s,category));
  const selectedCategory=approvedFor(s,event.category)?event.category:(allowedCategories[0]?.[0]||'');
  return <Shell title="Auction Seller Studio" subtitle="Prepare your live shopping event, control bids and track seller earnings."><Feedback error={studio.error || a.error} message={a.message} />{studio.loading && <p>Loading studio…</p>}{!!d?.assignedRooms?.length&&<section className="auc-panel"><h2>Rooms assigned to you</h2><p>Operate only the live auctions you have been assigned.</p><RoomManager rooms={d.assignedRooms} selected={assigned} onSelect={id=>{setAssigned(id);setSelected('');}} assigned studioLink/>{assignedRoom&&<HostControls key={assignedRoom._id} room={assignedRoom} refresh={studio.refresh} hosting={d.hosting} participation={cfg.data} delegated/>}</section>}{d && (!s || ['Pending', 'Rejected'].includes(s.status) ? <section className="auc-panel"><h2>Apply to become an auction seller</h2>{s && <p><Badge>{s.status}</Badge> {s.note}</p>}<form onSubmit={e => {
        e.preventDefault();
        a.act('/seller', application);
      }}><div className="auc-form-grid">{[['name', 'Business / seller name'], ['phone', 'Contact number'], ['pickup', 'Pickup address / landmark']].map(([k, t]) => <Field key={k} label={t} value={application[k]} required onChange={e => setApplication({
            ...application,
            [k]: e.target.value
          })} />)}<Community communities={cfg.data?.communities} value={application.community} onChange={e => setApplication({
            ...application,
            community: e.target.value
          })} /></div><TextArea label="Describe your products and business" required value={application.description} onChange={e => setApplication({
          ...application,
          description: e.target.value
        })} /><label className="auc-check"><input type="checkbox" checked={application.terms} onChange={e => setApplication({
            ...application,
            terms: e.target.checked
          })} /> I will provide accurate descriptions, follow the auction rules and fulfil each confirmed sale.</label><Button type="submit" disabled={a.busy || !application.terms}>Submit seller application</Button></form></section> : s.status === 'Suspended' ? <p className="auc-error">Your seller account is suspended. Contact admin.</p> : <><div className="auc-stats"><Stat label="Recorded sales (recent 150)" value={money(sales.filter(p => categoryOf(p)!=='practice' && p.payment === 'Paid').reduce((sum, p) => sum + p.winningCents, 0))} /><Stat label="Eligible outstanding settlement" value={money(sales.filter(p => categoryOf(p)!=='practice' && p.payment === 'Paid' && p.stage === 'Delivered' && !p.settledAt).reduce((sum, p) => sum + p.sellerDueCents, 0))} /></div><SellerHosting hosting={d.hosting} refresh={studio.refresh}/><section className="auc-panel"><h2>Upcoming & live auctions</h2><small>Room summaries refresh every 30 seconds. Open individual controls for the live timer.</small><Button kind="ghost" onClick={()=>{studio.refresh();cfg.refresh();}}>Refresh room status</Button>{warning&&<p className="auc-note" role="status">{warning}</p>}<Button disabled={!allowedCategories.length} onClick={() => setShowCreate(!showCreate)}>{showCreate ? 'Close setup' : 'Create an auction'}</Button>{!allowedCategories.length&&<p className="auc-note">No auction types are approved for this seller. Contact admin to grant category permissions.</p>}{showCreate && <form onSubmit={async e => {
          e.preventDefault();
          if(!approvedFor(s,selectedCategory))return;
          const result = await a.act('/rooms', {
            ...event,
            category:selectedCategory,
            scheduledAt: new Date(event.scheduledAt).toISOString(),
            lots
          });
          if (result) {
            setSelected(result.room._id);
            setAssigned('');
            setWarning([result.room.awaitingActivation?'Auction saved privately. Admin must enable live participation for this category before you can start.':'',result.scheduleWarning].filter(Boolean).join(' '));
            setShowCreate(false);
          }
        }}><Select label="Auction category" value={selectedCategory} onChange={e=>setEvent({...event,category:e.target.value})}>{!allowedCategories.length&&<option value="">No approved types</option>}{auctionChoices.map(([category,label])=><option key={category} value={category} disabled={!approvedFor(s,category)}>{label}{!approvedFor(s,category)?' (not approved)':''}</option>)}</Select><div className="auc-note"><p>{selectedCategory==='secure'?'Verified wallet deposits are required.':selectedCategory==='open'?'No customer funds are collected before bidding. Winning customers must pay the full item price.':selectedCategory==='practice'?'Practice hosting is approved separately from practice bidding. You can host your own simulation; approved practice bidders can join. No real money or delivery.':'Choose an approved auction type.'} Category cannot be changed after creation.</p>{selectedCategory&&cfg.data&&(liveEnabled(cfg.data,selectedCategory)?<strong>Live participation enabled.</strong>:<strong>Live participation paused. You can save a private scheduled auction now; admin must enable this category before you go live.</strong>)}{cfg.error&&<p>Live availability could not be checked. You can still save an approved schedule.</p>}</div><Field label="Auction title" required value={event.title} onChange={e => setEvent({
            ...event,
            title: e.target.value
          })} /><TextArea label="Description" required value={event.description} onChange={e => setEvent({
            ...event,
            description: e.target.value
          })} /><Field label="Scheduled date & time (your device's local time)" type="datetime-local" required value={event.scheduledAt} onChange={e => setEvent({
            ...event,
            scheduledAt: e.target.value
          })} /><Field label="Estimated session duration (minutes)" type="number" min="10" max="480" required value={event.plannedDurationMinutes} onChange={e=>setEvent({...event,plannedDurationMinutes:e.target.value})}/><Field label="YouTube live video URL (can add later)" value={event.videoId} onChange={e => setEvent({
            ...event,
            videoId: e.target.value
          })} />{lots.map((lot, i) => <LotForm key={i} lot={lot} edit={(k, v) => setLots(rows => rows.map((l, n) => n === i ? {
            ...l,
            [k]: v
          } : l))} remove={lots.length > 1 ? () => setLots(rows => rows.filter((_, n) => i !== n)) : null} />)}<Button kind="ghost" disabled={lots.length >= 40} onClick={() => setLots([...lots, newLot()])}>Add another product</Button> <Button type="submit" disabled={a.busy || !approvedFor(s,selectedCategory)}>Save scheduled auction</Button></form>}<RoomManager rooms={d.rooms} selected={selected} onSelect={id=>{setSelected(id);setAssigned('');}} counts={d.hosting?.statusCounts} studioLink/></section>{activeRoom && <HostControls key={activeRoom._id} room={activeRoom} refresh={studio.refresh} hosting={d.hosting} participation={cfg.data} />}<SellerBank seller={s} refresh={studio.refresh} /><section className="auc-panel"><h2>Auction sales & payouts</h2><Select label="Filter sales by auction" value={salesRoom} onChange={e=>setSalesRoom(e.target.value)}><option value="all">All auctions</option>{d.rooms.map(r=><option key={r._id} value={r._id}>{r.title}</option>)}</Select>{sales.filter(p=>salesRoom==='all'||p.room===salesRoom).map(p => <div className="auc-panel" key={p._id}><CategoryBadge category={categoryOf(p)}/><b>{p.item} · @{p.handle}</b><div className="auc-line"><span>Winning bid</span><b>{money(p.winningCents)}</b></div><div className="auc-line"><span>Commission / net seller earnings</span><b>{money(p.commissionCents)} / {money(p.sellerDueCents)}</b></div><p><Badge>{p.stage}</Badge> <Badge>{p.payment}</Badge> {p.settledAt ? `Settled ${date(p.settledAt)}` : p.payoutRequestedAt ? 'Payout requested' : 'Unsettled'}</p>{p.stage === 'Checkout' && <Button disabled={a.busy || !(p.payment==='Paid'||(p.payment==='Due'&&categoryOf(p)!=='practice'))} onClick={() => a.act(`/purchases/${p._id}/seller`, {
            action: 'ready'
          })}>Mark ready</Button>}{categoryOf(p)!=='practice' && p.stage === 'Delivered' && p.payment === 'Paid' && !p.settledAt && !p.payoutRequestedAt && <Button onClick={() => a.act(`/purchases/${p._id}/seller`, {
            action: 'requestPayout'
          })}>Request seller payout</Button>}</div>)}{!sales.some(p=>salesRoom==='all'||p.room===salesRoom) && <p>No auction sales for this selection.</p>}</section></>)}</Shell>;
}

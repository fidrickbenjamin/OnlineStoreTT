import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Shell, useData, useAction, request, Field, TextArea, Community, Button, Feedback, Select, Photo, Badge, Stat, money, date } from './AuctionUI';
import {categoryOf,CategoryBadge,categoryName,categoryEnabled,roomLink} from './AuctionBudget';
import { useLiveRoom } from './AuctionRoom';
import { compressBankReceipt } from '../payments/mobankingApi';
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
  refresh
}) {
  const live = useLiveRoom(room._id,categoryOf(room)==='practice'),
    r = live.data?.room || room,
    l = r.lots.find(l => String(l._id) === String(r.activeLot)),
    a = useAction(refresh),
    [url, setUrl] = useState(room.videoId || ''),
    [seconds, setSeconds] = useState('30'),
    [handle, setHandle] = useState(''),
    [lot, setLot] = useState(newLot),
    [showAdd, setShowAdd] = useState(false),
    [confirmCancel, setConfirmCancel] = useState(false);
  const base = `/rooms/${room._id}`,
    run = (action, fields = {}) => a.act(`${base}/control`, {
      action,
      ...fields
    });
  return <section className="auc-panel auc-host"><div className="auc-line"><h3>{r.title}</h3><CategoryBadge category={categoryOf(r)}/><Badge>{r.status}</Badge></div><Link to={roomLink(r)} target="_blank" rel="noreferrer">Open viewer room ↗</Link><Feedback error={a.error || live.error} message={a.message} />{['Scheduled', 'Live'].includes(r.status) && <><form className="auc-inline" onSubmit={e => {
        e.preventDefault();
        run('video', {
          videoId: url
        });
      }}><Field label="YouTube live link or video ID" value={url} onChange={e => setUrl(e.target.value)} required /><Button type="submit" disabled={a.busy}>Save live video</Button></form>{r.status === 'Scheduled' && <><Button disabled={a.busy || (!r.videoId&&categoryOf(r)!=='practice')} onClick={() => run('start')}>Go live</Button><Button kind="ghost" onClick={() => setShowAdd(!showAdd)}>Add item</Button>{showAdd && <form onSubmit={async e => {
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
          })} /><Button type="submit" disabled={a.busy}>Add to queue</Button></form>}</>}{r.status === 'Live' && <>{l ? <div className="auc-host-active"><h4>{l.name}</h4><strong>{money(l.currentCents ?? l.startCents)} · {l.leaderHandle ? `@${l.leaderHandle}` : 'No bids'}</strong><p>{l.state === 'Paused' ? 'Paused' : `${Math.max(0, Math.ceil((new Date(l.endAt).getTime() - live.now) / 1000))} seconds left`}</p><div className="auc-inline"><Button disabled={a.busy} onClick={() => run(l.state === 'Paused' ? 'resume' : 'pause')}>{l.state === 'Paused' ? 'Resume' : 'Pause'} timer</Button><Field label="Extend seconds" type="number" min="5" max="120" value={seconds} onChange={e => setSeconds(e.target.value)} /><Button kind="ghost" disabled={a.busy || l.state === 'Paused'} onClick={() => run('extend', {
              seconds
            })}>Extend time</Button></div></div> : <Button kind="ghost" disabled={a.busy} onClick={() => run('end')}>End livestream</Button>}<div className="auc-panel"><h4>Live moderation</h4><Field label="Auction username" value={handle} onChange={e => setHandle(e.target.value)} placeholder="username" /><div className="auc-inline">{[['mute', 'Restrict'], ['unmute', 'Restore'], ['moderator', 'Assign moderator'], ['removeModerator', 'Remove moderator']].map(([action, label]) => <Button kind="ghost" key={action} disabled={a.busy || !handle} onClick={() => a.act(`${base}/moderate`, {
              action,
              handle
            })}>{label}</Button>)}</div>{live.data?.chat.map(m => <div className="auc-line" key={m._id}><span>@{m.handle}: {m.message}</span><Button kind="ghost" disabled={a.busy} onClick={() => a.act(`${base}/moderate`, {
              action: 'hide',
              message: m._id
            })}>Hide</Button></div>)}</div></>}</>}<h4>Product queue</h4>{r.lots.map((item, i) => <div className="auc-queue" key={item._id}><Photo src={item.image} /><div><b>{i + 1}. {item.name}</b><small>{money(item.startCents)} · {item.duration}s</small></div><Badge>{item.state}</Badge>{r.status === 'Live' && !l && item.state === 'Queued' && <Button disabled={a.busy} onClick={() => run('openLot', {
        lot: item._id
      })}>Start lot</Button>}{r.status === 'Scheduled' && r.lots.length > 1 && <Button kind="ghost" disabled={a.busy} onClick={() => run('removeLot', {
        lot: item._id
      })}>Remove</Button>}</div>)}{['Scheduled', 'Live'].includes(r.status) && <><label className="auc-check"><input type="checkbox" checked={confirmCancel} onChange={e => setConfirmCancel(e.target.checked)} /> Confirm cancellation (outstanding winning purchases remain).</label><Button kind="danger" disabled={a.busy || !confirmCancel} onClick={() => run('cancel')}>Cancel auction</Button></>}</section>;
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
  const studio = useData('/studio'),
    cfg = useData('/config'),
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
      scheduledAt: ''
    }),
    [lots, setLots] = useState([newLot()]),
    [selected, setSelected] = useState(''),
    [showCreate, setShowCreate] = useState(false);
  const activeRoom = d?.rooms.find(r => r._id === selected),
    sales = d?.purchases || [];
  return <Shell title="Auction Seller Studio" subtitle="Prepare your live shopping event, control bids and track seller earnings."><Feedback error={studio.error || a.error} message={a.message} />{studio.loading && <p>Loading studio…</p>}{d && (!s || ['Pending', 'Rejected'].includes(s.status) ? <section className="auc-panel"><h2>Apply to become an auction seller</h2>{s && <p><Badge>{s.status}</Badge> {s.note}</p>}<form onSubmit={e => {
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
          })} /> I will provide accurate descriptions, follow the auction rules and fulfil each confirmed sale.</label><Button type="submit" disabled={a.busy || !application.terms}>Submit seller application</Button></form></section> : s.status === 'Suspended' ? <p className="auc-error">Your seller account is suspended. Contact admin.</p> : <><div className="auc-stats"><Stat label="Recorded sales (recent 150)" value={money(sales.filter(p => categoryOf(p)!=='practice' && p.payment === 'Paid').reduce((sum, p) => sum + p.winningCents, 0))} /><Stat label="Eligible outstanding settlement" value={money(sales.filter(p => categoryOf(p)!=='practice' && p.payment === 'Paid' && p.stage === 'Delivered' && !p.settledAt).reduce((sum, p) => sum + p.sellerDueCents, 0))} /></div><section className="auc-panel"><h2>Upcoming & live auctions</h2><Button onClick={() => setShowCreate(!showCreate)}>{showCreate ? 'Close setup' : 'Create an auction'}</Button>{showCreate && <form onSubmit={async e => {
          e.preventDefault();
          const result = await a.act('/rooms', {
            ...event,
            scheduledAt: new Date(event.scheduledAt).toISOString(),
            lots
          });
          if (result) {
            setSelected(result.room._id);
            setShowCreate(false);
          }
        }}><Select label="Auction category" value={event.category} onChange={e=>setEvent({...event,category:e.target.value})}><option value="secure" disabled={s.secureAllowed===false||!cfg.data?.enabled}>Secure Auction — verified deposit</option><option value="open" disabled={!s.openAllowed||!cfg.data?.openEnabled}>Open Auction — payment after winning</option><option value="practice" disabled={!s.practiceAllowed||!d.practiceAllowed||!cfg.data?.practiceEnabled}>Private Practice Auction — simulated</option></Select><p className="auc-note">{event.category==='secure'?'Verified wallet deposits are required.':event.category==='open'?'No customer funds are collected before bidding. Winning customers must pay the full item price.':'Only approved practice users can join. No real money or delivery.'} Category cannot be changed after creation.</p><Field label="Auction title" required value={event.title} onChange={e => setEvent({
            ...event,
            title: e.target.value
          })} /><TextArea label="Description" required value={event.description} onChange={e => setEvent({
            ...event,
            description: e.target.value
          })} /><Field label="Scheduled date & time (your device's local time)" type="datetime-local" required value={event.scheduledAt} onChange={e => setEvent({
            ...event,
            scheduledAt: e.target.value
          })} /><Field label="YouTube live video URL (can add later)" value={event.videoId} onChange={e => setEvent({
            ...event,
            videoId: e.target.value
          })} />{lots.map((lot, i) => <LotForm key={i} lot={lot} edit={(k, v) => setLots(rows => rows.map((l, n) => n === i ? {
            ...l,
            [k]: v
          } : l))} remove={lots.length > 1 ? () => setLots(rows => rows.filter((_, n) => i !== n)) : null} />)}<Button kind="ghost" disabled={lots.length >= 40} onClick={() => setLots([...lots, newLot()])}>Add another product</Button> <Button type="submit" disabled={a.busy || !categoryEnabled(cfg.data,event.category) || (event.category==='secure'?s.secureAllowed===false:event.category==='open'?!s.openAllowed:!s.practiceAllowed||!d.practiceAllowed)}>Save scheduled auction</Button></form>}<div className="auc-tabs">{d.rooms.map(r => <Button key={r._id} kind={selected === r._id ? 'primary' : 'ghost'} onClick={() => setSelected(r._id)}>{r.title} · {categoryName(categoryOf(r))} · {r.status}</Button>)}</div></section>{activeRoom && <HostControls key={activeRoom._id} room={activeRoom} refresh={studio.refresh} />}<SellerBank seller={s} refresh={studio.refresh} /><section className="auc-panel"><h2>Auction sales & payouts</h2>{sales.map(p => <div className="auc-panel" key={p._id}><CategoryBadge category={categoryOf(p)}/><b>{p.item} · @{p.handle}</b><div className="auc-line"><span>Winning bid</span><b>{money(p.winningCents)}</b></div><div className="auc-line"><span>Commission / net seller earnings</span><b>{money(p.commissionCents)} / {money(p.sellerDueCents)}</b></div><p><Badge>{p.stage}</Badge> <Badge>{p.payment}</Badge> {p.settledAt ? `Settled ${date(p.settledAt)}` : p.payoutRequestedAt ? 'Payout requested' : 'Unsettled'}</p>{p.stage === 'Checkout' && <Button disabled={a.busy || !(p.payment==='Paid'||(p.payment==='Due'&&categoryOf(p)!=='practice'))} onClick={() => a.act(`/purchases/${p._id}/seller`, {
            action: 'ready'
          })}>Mark ready</Button>}{categoryOf(p)!=='practice' && p.stage === 'Delivered' && p.payment === 'Paid' && !p.settledAt && !p.payoutRequestedAt && <Button onClick={() => a.act(`/purchases/${p._id}/seller`, {
            action: 'requestPayout'
          })}>Request seller payout</Button>}</div>)}{!sales.length && <p>No auction sales yet.</p>}</section></>)}</Shell>;
}

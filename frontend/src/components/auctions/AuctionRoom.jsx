import React, { useEffect, useRef, useState } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ROOT, request, useData, useAction, Shell, Feedback, Photo, Button, Badge, money, coins, date } from './AuctionUI';
import { categoryOf, CategoryBadge, categoryEnabled, BudgetModal } from './AuctionBudget';
import { uploadKey } from '../payments/mobankingApi';
export function useLiveRoom(id, practice=false, hostOnly=false) {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [connected, setConnected] = useState(false),
    [last, setLast] = useState(0),
    [now, setNow] = useState(Date.now());
  const offset = useRef(0);
  useEffect(() => {
    let active = true,
      source = null,
      latest = 0,
      fetching = false;
    setData(null);
    setConnected(false);
    setError('');
    const accept = d => {
      if (!active || !d?.room || d.serverNow < latest) return;
      latest = d.serverNow;
      offset.current = d.serverNow - Date.now();
      setLast(Date.now());
      setData(d);
      setError('');
    };
    const poll = async () => {
      if (!active || fetching) return;
      fetching = true;
      try {
        accept(await request(hostOnly?`/rooms/${id}/host-view`:practice?`/practice/rooms/${id}`:`/rooms/${id}`));
      } catch (e) {
        if (active) setError(e.message);
      } finally {
        fetching = false;
      }
    };
    poll();
    if (!practice && !hostOnly && typeof EventSource !== 'undefined') {
      source = new EventSource(`${ROOT}/rooms/${id}/events`);
      source.onmessage = e => {
        try {
          accept(JSON.parse(e.data));
          setConnected(true);
        } catch {}
      };
      source.addEventListener('clock', e => {
        try {
          const t = JSON.parse(e.data).serverNow;
          if (active && t >= latest) {
            latest = t;
            offset.current = t - Date.now();
            setLast(Date.now());
            setConnected(true);
            setError('');
          }
        } catch {}
      });
      source.onerror = () => setConnected(false);
    }
    const fallback = setInterval(() => {
        if (!source || source.readyState !== 1 || Date.now() - latest + offset.current > 4000) poll();
      }, 2200),
      clock = setInterval(() => setNow(Date.now()), 200);
    return () => {
      active = false;
      source?.close();
      clearInterval(fallback);
      clearInterval(clock);
    };
  }, [id,practice,hostOnly]);
  return {
    data,
    error,
    connected,
    now: now + offset.current,
    fresh: Date.now() - last < 5500
  };
}
export default function AuctionRoom() {
  const {
      id
    } = useParams(),
    {
      isAuthenticated
    } = useSelector(s => s.auth),
    location=useLocation(), practice=new URLSearchParams(location.search).get('practice')==='1',
    live = useLiveRoom(id,practice),
    account = useData(isAuthenticated ? '/wallet' : null, 5000),
    cfg = useData('/config', 15000),
    access = useData(isAuthenticated ? `/rooms/${id}/access` : null, 10000),
    a = useAction(account.refresh),
    [agreed, setAgreed] = useState(false),
    [chat, setChat] = useState(''),
    [bidKey, setBidKey] = useState(null),
    [bidMessage, setBidMessage] = useState(''),[showBudget,setShowBudget]=useState(false),[prompted,setPrompted]=useState(false);
  const r = live.data?.room,
    l = r?.lots.find(l => String(l._id) === String(r.activeLot)),
    last = r?.lots.filter(l => ['Sold', 'Unsold', 'Cancelled'].includes(l.state)).sort((a, b) => new Date(b.finishedAt || 0) - new Date(a.finishedAt || 0))[0],
    remain = l?.state === 'Paused' ? Math.ceil(l.remainingMs / 1000) : l?.endAt ? Math.max(0, Math.ceil((new Date(l.endAt).getTime() - live.now) / 1000)) : 0;
  const activeLotRef=useRef(l?._id);
  activeLotRef.current=l?._id;
  const refreshAccount=account.refresh;
  useEffect(()=>{
    if(isAuthenticated&&last?.finishedAt) refreshAccount();
  },[isAuthenticated,last?._id,last?.finishedAt,refreshAccount]);
  const wallet = account.data?.wallet, category=categoryOf(r), noncash=category!=='secure',
    budget=account.data?.budgets?.[category], balance=noncash?(budget?.available||0):wallet?.available||0,
    needsBudget=noncash&&(!budget?.acceptedAt||(category==='open'&&budget.termsRevision!==cfg.data?.termsRevision)),
    login = `/login?redirect=${encodeURIComponent(`/auction-hub/live/${id}${practice?'?practice=1':''}`)}`;
  const staff=access.data?.staff===true;
  const active = !staff && l?.state === 'Active' && remain > 0 && live.fresh && categoryEnabled(cfg.data,category);
  const ownsLead = Boolean(wallet?.handle && l?.leaderHandle?.toLowerCase() === wallet.handle.toLowerCase());
  const needed = noncash ? (ownsLead ? (l?.nextCents||0)-(l?.currentCents||0) : l?.nextCents||0) : ownsLead?0:l?.depositCents||0;
  useEffect(()=>{
    if(r&&isAuthenticated&&!staff&&access.data&&wallet?.handle&&cfg.data&&account.data&&noncash&&categoryEnabled(cfg.data,category)&&!budget?.suspended&&!prompted&&(needsBudget||balance<needed||balance===0)&&['Scheduled','Live'].includes(r.status)){
      setShowBudget(true);setPrompted(true);
    }
  },[r,isAuthenticated,staff,access.data,wallet?.handle,cfg.data,account.data,noncash,category,budget?.suspended,prompted,needsBudget,balance,needed]);
  useEffect(() => {
    setPrompted(false);setShowBudget(false);
    setAgreed(false);
    setBidKey(null);
  }, [id]);
  useEffect(() => {
    setBidMessage('');
    setBidKey(null);
  }, [l?._id, l?.nextCents]);
  const doBid = async () => {
    if (!l) return;
    const k = bidKey || uploadKey();
    setBidKey(k);
    const result = await a.act(`/rooms/${id}/bid`, {
      lot: l._id,
      key: k,
      amount: l.nextCents / 100,
      terms: true
    });
    if (result && activeLotRef.current===l._id) {
      setBidMessage('Your bid was accepted.');
      setBidKey(null);
    }
  };
  return <Shell title={r?.title || 'Live auction'} subtitle={r ? `${r.sellerName} · ${r.community}` : 'Loading the live room…'}>{practice&&!isAuthenticated&&<Link className="auc-button primary" to={login}>Sign in to approved practice account</Link>}{r&&<div className="auc-room-category"><CategoryBadge category={category}/>{noncash&&<small>{category==='practice'?'Private simulation · no real payments':'No upfront payment · full winning price payable'}</small>}{noncash&&!staff&&wallet?.handle&&<Button kind="ghost" onClick={()=>setShowBudget(true)}>Set bidding budget</Button>}</div>}{showBudget&&!staff&&noncash&&cfg.data&&<BudgetModal category={category} budget={budget} config={cfg.data} refresh={account.refresh} close={()=>setShowBudget(false)}/>}<Feedback error={live.error || a.error} message={bidMessage} />{r && <div className="auc-live"><section className="auc-live-main"><div className="auc-watch"><div className="auc-watch-head"><Badge>{r.status}</Badge><span>{live.connected ? '● Live connection' : '◌ Reconnecting / polling'}</span>{live.data.viewers !== undefined && <span><i className="bi bi-people" /> {live.data.viewers}</span>}</div>{r.videoId ? <iframe title={`${r.title} live video`} src={`https://www.youtube-nocookie.com/embed/${r.videoId}?playsinline=1&rel=0`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> : <div className="auc-video-off"><i className="bi bi-camera-video-off" /><p>Waiting for the host to attach the livestream.</p></div>}</div>{l ? <section className="auc-panel auc-current"><div className="auc-lot-heading"><Photo src={l.image} alt={l.name} /><div><span className="auc-eyebrow">{l.attempt>1?`Rerun · Attempt ${l.attempt}`:'Current item'}</span><h2>{l.name}</h2><p>{l.condition} · {l.description}</p></div></div><div className="auc-timer"><div><small>{l.leaderHandle ? 'Leading bidder' : 'Starting price'}</small><strong>{l.leaderHandle ? `@${l.leaderHandle}` : money(l.startCents)}</strong></div><div className={remain <= 5 ? 'auc-clock danger' : 'auc-clock'}><b>{String(Math.floor(remain / 60)).padStart(2, '0')}:{String(remain % 60).padStart(2, '0')}</b><small>{l.state === 'Paused' ? 'Paused' : 'Time remaining'}</small></div></div><div className="auc-stats"><div><small>Current bid</small><strong>{money(l.currentCents ?? l.startCents)}</strong></div><div><small>{noncash?'Budget needed for next bid':'Deposit required'}</small><strong>{coins(noncash?l.nextCents:l.depositCents)} coins</strong></div></div>{l.leaderHandle && !l.reserveMet && <small>Reserve not yet met.</small>}{!live.fresh && <p className="auc-error">Connection interrupted. Bidding is paused on this device until it resynchronises.</p>}{staff ? <p className="auc-note">Room staff cannot bid in this auction. <Link to="/auction-hub/studio">Open Seller Studio</Link></p> : !isAuthenticated ? <Link className="auc-button primary" to={login}>Sign in to bid</Link> : !wallet?.handle ? <Link className="auc-button primary" to="/me/auctions">Choose your auction username</Link> : <><div className="auc-wallet-line"><span>Available: <b>{coins(balance)} coins</b></span>{noncash?<Button kind="ghost" onClick={()=>setShowBudget(true)}>Set budget</Button>:<Link to="/me/auctions">Load coins ↗</Link>}</div><details className="auc-terms" id="auction-terms"><summary>Auction rules & payment terms</summary><p>{r.terms}</p><p>{noncash?(category==='practice'?'Simulated bids and checkout only.':'Open bidding credits are not payment; the full winning price plus delivery is payable.'):('Deposit policy: '+(r.depositMode==='apply'?'Apply deposit to purchase':'Release after confirmed full payment')+'.')} The server timer governs all bids.</p></details><div className="auc-bid-dock"><div className="auc-dock-meta"><strong>{String(Math.floor(remain/60)).padStart(2,'0')}:{String(remain%60).padStart(2,'0')} · {l.state==='Paused'?'Paused':'Remaining'}</strong><span>{coins(balance)} coins available</span></div><label className="auc-check"><input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} /> {category==='practice'?'I accept the practice rules.':"I accept this auction's terms and will complete payment if I win."}</label><a className="auc-dock-terms" href="#auction-terms" onClick={()=>{const terms=document.getElementById('auction-terms');if(terms)terms.open=true;}}>View auction terms</a><Button disabled={!active || !agreed || a.busy || balance < needed || needsBudget || budget?.suspended} onClick={doBid}>{a.busy ? 'Submitting…' : `Place bid · ${money(l.nextCents)}`}</Button>{(balance < needed || needsBudget) && <small>{noncash?'Set an adequate budget and accept the terms before bidding.':`Load at least ${coins(l.depositCents)} available coins to bid.`}</small>}{budget?.suspended&&<small>Open bidding access is suspended.</small>}</div></>}</section> : last?.state === 'Sold' ? <section className="auc-winner" role="status"><i className="bi bi-trophy-fill" /><span>Congratulations!</span><h2>@{last.leaderHandle}</h2><Photo src={last.image} alt={last.name} /><h3>{last.name}</h3><strong>{money(last.currentCents)}</strong><p>{wallet?.handle === last.leaderHandle ? (category==='practice'?'Practice win! Open your inbox to simulate checkout.':'You won! Open your inbox for payment and delivery.') : 'Winning bid confirmed by Tactical Trends.'}</p>{wallet?.handle === last.leaderHandle && <Link className="auc-button primary" to="/me/auctions">Open my inbox</Link>}</section> : last?.state==='Unsold'&&r.status==='Live' ? <section className="auc-panel auc-unsold-result" role="status"><span className="auc-eyebrow">Auction update</span><h2>Lot closed without sale</h2><div className="auc-lot-heading"><Photo src={last.image} alt={last.name}/><div><h3>{last.name}</h3><p>Attempt {last.attempt||1} · Unsold</p></div></div><p>{last.leaderHandle?'The reserve price was not reached. Any reserved bidding credits or deposit have been released.':'No bids were placed before the countdown ended.'}</p><p>No purchase was created. The host may restart this item or start the next lot.</p></section> : <section className="auc-panel"><h2>{r.status === 'Ended' ? 'Auction ended' : last?.state === 'Unsold' ? 'Last lot closed without sale' : 'Waiting for the next item'}</h2><p>{r.status === 'Scheduled' ? `Scheduled: ${date(r.scheduledAt)}` : 'The host controls the product queue.'}</p></section>}</section><aside className="auc-live-side"><section className="auc-panel"><h3>Live chat</h3><div className="auc-chat" role="log" aria-live="polite">{live.data.chat.map(m => <p key={m._id}><b>@{m.handle}</b> {m.message}{access.data?.moderate && <span className="auc-inline"><Button kind="ghost" disabled={a.busy} onClick={() => a.act(`/rooms/${id}/moderate`, {
                  action: 'hide',
                  message: m._id
                })}>Hide</Button><Button kind="ghost" disabled={a.busy} onClick={() => a.act(`/rooms/${id}/moderate`, {
                  action: 'mute',
                  handle: m.handle
                })}>Restrict</Button></span>}</p>)}{!live.data.chat.length && <p>No messages yet.</p>}</div>{wallet?.handle && r.status === 'Live' ? <form className="auc-chat-form" onSubmit={async e => {
            e.preventDefault();
            if (await a.act(`/rooms/${id}/chat`, {
              message: chat
            })) setChat('');
          }}><input aria-label="Live chat message" maxLength={240} value={chat} onChange={e => setChat(e.target.value)} placeholder="Say something…" required /><Button type="submit" disabled={a.busy}>Send</Button></form> : <small>Sign in and choose a username to join chat.</small>}</section><section className="auc-panel"><h3>Latest bids</h3>{live.data.bids.length ? live.data.bids.map(b => <div className="auc-line" key={b._id}><span>@{b.handle}</span><b>{money(b.amountCents)}</b></div>) : <p>No bids yet.</p>}</section><section className="auc-panel"><h3>Item queue</h3>{r.lots.map((lot, i) => <div className="auc-queue" key={lot._id}><Photo src={lot.image} /><div><b>{i + 1}. {lot.name}</b><small>{money(lot.startCents)}{lot.attempt>1?` · Attempt ${lot.attempt}`:''}{lot.rerunTo?' · Rerun started':''}</small></div><Badge>{lot.state}</Badge></div>)}</section></aside></div>}</Shell>;
}

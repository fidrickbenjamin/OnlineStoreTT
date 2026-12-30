import React from 'react';
import { Link } from 'react-router-dom';
import { Shell, useData, Feedback, Badge, Photo, date, money } from './AuctionUI';
export default function AuctionHub() {
  const {
      data,
      error,
      loading
    } = useData('/rooms', 7000),
    cfg = useData('/config', 15000);
  const rooms = data?.rooms || [],
    live = rooms.filter(r => r.status === 'Live'),
    upcoming = rooms.filter(r => r.status === 'Scheduled'),
    ended = rooms.filter(r => r.status === 'Ended');
  return <Shell title="Bid live. Discover something new." subtitle="Watch local sellers, compete for unique finds and arrange collection or delivery across Dominica."><section className="auc-hero"><div><span className="auc-eyebrow">The live marketplace</span><h2>Going once.<br />Going twice.</h2><p>One community. Real sellers. Real-time auctions.</p><Link className="auc-button primary" to="/me/auctions">My auction wallet</Link><Link className="auc-button ghost" to="/auction-hub/studio">Become a seller</Link></div><i aria-hidden="true" className="bi bi-hammer" /></section>{cfg.data && !cfg.data.enabled && <div className="auc-note">Auction sales are not accepting bids or top-ups yet. Browse scheduled auctions and review the wallet when participation opens.</div>}<Feedback error={error || cfg.error} />{loading && <p role="status">Loading auctions…</p>}{[['Live now', live], ['Upcoming auctions', upcoming], ['Recently ended', ended]].map(([label, rows]) => <section className="auc-section" key={label}><h2>{label} <small>{rows.length}</small></h2>{!rows.length ? <p className="auc-empty">{label === 'Live now' ? 'No sellers are live right now. Check the schedule below.' : 'No auctions to display yet.'}</p> : <div className="auc-grid">{rows.map(r => <Link key={r._id} to={`/auction-hub/live/${r._id}`} className="auc-event"><div className="auc-event-photo"><Photo src={r.lots.find(l => String(l._id) === String(r.activeLot))?.image || r.lots[0]?.image} /><Badge>{r.status === 'Live' ? 'Live' : r.status}</Badge></div><div><h3>{r.title}</h3><p>{r.sellerName} · {r.community}</p><small>{date(r.scheduledAt)} · {r.lots.length} lots</small>{r.status === 'Live' && <p className="auc-price">Join live auction →</p>}{r.status === 'Scheduled' && <p>From {money(r.lots[0]?.startCents)}</p>}</div></Link>)}</div>}</section>)}</Shell>;
}

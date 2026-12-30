import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Shell, useData, useAction, Feedback, Button, Badge, money } from './AuctionUI';
function Job({
  p,
  refresh
}) {
  const [cash, setCash] = useState(false),
    a = useAction(refresh);
  return <article className="auc-panel"><h3>{p.item} <Badge>{p.stage}</Badge></h3><p><b>Pickup:</b> {p.pickup}, {p.community}</p><p><b>Delivery:</b> {p.address?.name} · {p.address?.phone}<br />{p.address?.details}, {p.address?.community}</p><p>Driver payout: {money(p.driverCents)} · {p.driverPaidAt ? 'Paid' : 'Awaiting reconciliation'}</p>{p.collectCents > 0 && <p className="auc-note">Cash to collect on delivery: <b>{money(p.collectCents)}</b></p>}{p.stage === 'Assigned' && <Button disabled={a.busy} onClick={() => a.act(`/driver/${p._id}/progress`, {
      action: 'pickup'
    })}>Confirm pickup</Button>}{p.stage === 'PickedUp' && <>{p.collectCents > 0 && <label className="auc-check"><input type="checkbox" checked={cash} onChange={e => setCash(e.target.checked)} /> I collected the full cash balance.</label>}<Button disabled={a.busy || (p.collectCents > 0 && !cash)} onClick={() => a.act(`/driver/${p._id}/progress`, {
        action: 'complete',
        cashCollected: cash
      })}>Confirm delivery</Button></>}<Feedback error={a.error} message={a.message} /></article>;
}
export default function AuctionDriver() {
  const d = useData('/driver', 12000);
  return <Shell title="Auction deliveries" subtitle="Assignments for approved Tactical Trends delivery drivers."><Link className="auc-button ghost" to="/driver-centre">Return to Driver Centre</Link><Feedback error={d.error} />{d.loading ? <p>Loading jobs…</p> : !d.data?.purchases.length ? <p className="auc-empty">There are no auction deliveries assigned to this account.</p> : d.data.purchases.map(p => <Job key={p._id} p={p} refresh={d.refresh} />)}</Shell>;
}

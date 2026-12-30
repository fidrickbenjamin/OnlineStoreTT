import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import {categoryOf,CategoryBadge,BudgetCards,BudgetForm,roomLink} from './AuctionBudget';
import UserLayout from '../layout/UserLayout';
import { ROOT, useData, useAction, Feedback, Field, Select, Community, Button, Badge, ProofForm, coins, money, date, methodName, Photo } from './AuctionUI';
function Purchase({
  p,
  bank,
  communities,
  refresh,
  user,
  proofs
}) {
  const [open, setOpen] = useState(false),
    [fulfilment, setFulfilment] = useState(p.fulfilment || 'delivery'),
    [address, setAddress] = useState({
      name: p.address?.name || user?.name || '',
      phone: p.address?.phone || user?.contactPhone || '',
      community: p.address?.community || user?.shippingInfo?.city || '',
      details: p.address?.details || user?.shippingInfo?.address || ''
    }),
    [method, setMethod] = useState(p.method || ''),
    a = useAction(refresh);
  const path = `/purchases/${p._id}`,
    canCheckout = p.payment === 'Due' && !p.method && ['Won', 'Checkout'].includes(p.stage),
    overdue = p.payment === 'Due' && Date.now() > new Date(p.deadline);
  const previousProof = proofs?.find(x => x._id === p.proof);
  const saved = (user?.savedRecipients || []).map(r => ({
    label: r.label,
    name: r.recipientName,
    phone: r.phoneNo,
    community: r.city,
    details: [r.address, r.landmark, r.deliveryNotes].filter(Boolean).join(', ')
  }));
  if(categoryOf(p)==='practice') return <article className="auc-panel auc-purchase"><CategoryBadge category="practice"/><h3>{p.item} · {money(p.winningCents)} (simulated)</h3><p><Badge>{p.stage}</Badge> <Badge>{p.payment}</Badge> · No real money or delivery.</p><Button kind="ghost" onClick={()=>{setOpen(!open);if(!open&&!p.readAt)a.act(`${path}/read`,{});}}>{open?'Close':'View practice win'}</Button>{open&&<div className="auc-purchase-detail"><img style={{width:'100%',maxWidth:420}} src={`${ROOT}${path}/confirmation`} alt="Practice winning bid confirmation"/>{p.stage==='Won'&&p.payment==='Due'&&<Button disabled={a.busy} onClick={()=>a.act(`${path}/checkout`,{action:'simulateCheckout'})}>Simulate checkout</Button>}<p>Admin can simulate payment and collection. No transfer is required.</p></div>}<Feedback error={a.error} message={a.message}/></article>;
  return <article className="auc-panel auc-purchase"><CategoryBadge category={categoryOf(p)}/><div className="auc-purchase-heading"><Photo src={p.image} /><div><h3>{p.item}</h3><small>{p.reference} · {p.sellerName}</small><p><Badge>{p.stage}</Badge> <Badge>{p.payment}</Badge>{!p.readAt && <span className="auc-badge green">New</span>} {overdue && <span className="auc-badge red">Payment deadline passed</span>}</p></div><div><strong>{money(p.winningCents)}</strong><Button kind="ghost" onClick={() => {
          setOpen(!open);
          if (!open && !p.readAt) a.act(`${path}/read`, {});
        }}>{open ? 'Close' : 'View win'}</Button></div></div>{open && <div className="auc-purchase-detail"><section className="auc-confirmation"><h4>Congratulations, @{p.handle}!</h4><p>You won this item on {date(p.wonAt)}. Payment deadline: {date(p.deadline)}.</p><img src={`${ROOT}${path}/confirmation`} alt={`Official winning announcement for ${p.item}`} /><a href={`${ROOT}${path}/confirmation?download=1`} download>Download winning confirmation</a></section><div className="auc-line"><span>Winning bid</span><b>{money(p.winningCents)}</b></div><div className="auc-line"><span>Delivery fee</span><b>{p.feeCents == null ? 'Awaiting choice / quote' : money(p.feeCents)}</b></div>{categoryOf(p)==='secure'?<div className="auc-line"><span>{p.depositMode === 'apply' ? 'Deposit applied to purchase' : 'Deposit released after payment'}</span><b>{money(p.depositCents)} · {p.depositState}</b></div>:<p className="auc-note">Open Auction · No deposit was collected. The full winning price and delivery fee are payable.</p>}{p.balanceCents != null && <div className="auc-total"><span>{p.payment === 'Paid' ? 'Amount reconciled' : 'Balance to pay'}</span><strong>{money(p.balanceCents)}</strong></div>}{canCheckout && <><form onSubmit={e => {
          e.preventDefault();
          a.act(`${path}/checkout`, {
            action: 'address',
            fulfilment,
            address
          });
        }}><Select label="Delivery or collection" value={fulfilment} onChange={e => setFulfilment(e.target.value)}><option value="delivery">Deliver in Dominica</option><option value="collection">Self collection</option></Select>{fulfilment === 'delivery' && <>{saved.length > 0 && <Select label="Use a saved recipient" defaultValue="" onChange={e => {
              if (e.target.value !== '') setAddress(saved[Number(e.target.value)]);
            }}><option value="">Enter address manually</option>{saved.map((r, i) => <option key={i} value={i}>{r.label}</option>)}</Select>}<div className="auc-form-grid">{[['name', 'Recipient name'], ['phone', 'Contact phone'], ['details', 'Address / landmark']].map(([k, label]) => <Field key={k} label={label} value={address[k]} required onChange={e => setAddress({
                ...address,
                [k]: e.target.value
              })} />)}<Community value={address.community} onChange={e => setAddress({
                ...address,
                community: e.target.value
              })} communities={communities} /></div></>}<Button type="submit" disabled={a.busy}>Get delivery price / save collection</Button></form>{p.fulfilment && p.quoteNote && <p className="auc-note">{p.quoteNote}</p>}{p.feeCents != null && p.fulfilment && <form onSubmit={e => {
          e.preventDefault();
          a.act(`${path}/checkout`, {
            action: 'confirm',
            revision: p.revision,
            feeCents: p.feeCents,
            method
          });
        }}><p>Review your saved {p.fulfilment === 'collection' ? 'collection' : 'delivery'} choice{p.address ? `: ${p.address.name}, ${p.address.details}, ${p.address.community}` : ''}. Delivery costs {money(p.feeCents)}.</p><Select label="Payment arrangement" value={method} required onChange={e => setMethod(e.target.value)}><option value="">Choose payment</option>{p.methods.filter(m => m !== 'COD' || p.fulfilment === 'delivery').map(m => <option key={m} value={m}>{methodName(m)}</option>)}</Select><Button type="submit" disabled={a.busy}>Confirm delivery and payment</Button></form>}</>}{p.method && <p className="auc-note">Payment arrangement: <b>{methodName(p.method)}</b>{p.method === 'EXTERNAL' && p.payment === 'Due' ? ' · Contact Tactical Trends to arrange payment. Admin will confirm the recorded amount.' : p.method === 'COD' && p.payment === 'Due' ? ' · Pay the balance to the authorised driver upon delivery.' : ''}</p>}{previousProof?.status === 'Rejected' && <p className="auc-error">Payment evidence rejected: {previousProof.note}. If you already transferred, do not pay again; contact Tactical Trends to resolve the existing payment.</p>}{p.method === 'NBD' && p.payment === 'Due' && p.balanceCents > 0 && <ProofForm correction={previousProof?.status === 'Rejected'} originalReference={previousProof?.reference} bank={bank} path={`${path}/proof`} amount={p.balanceCents} refresh={refresh} />} {p.payment === 'Review' && <p className="auc-note">Payment evidence received. Please wait for verification and do not transfer again.</p>}{p.payment === 'RefundPending' && <p className="auc-note">Refund processing; fulfilment is paused.</p>}{p.payment === 'Refunded' && <p className="auc-success">Refund recorded. Any applied verified coin deposit was returned to your secure wallet.</p>}{p.payment === 'Paid' && <p className="auc-success">Payment confirmed. Follow the delivery or collection status above.</p>}<Feedback error={a.error} message={a.message} /></div>}</article>;
}
export default function AuctionAccount() {
  const {
      user
    } = useSelector(s => s.auth),
    me = useData('/me', 8000),
    cfg = useData('/config'),
    [handle, setHandle] = useState(''),
    [tab, setTab] = useState('inbox'),[purchaseCategory,setPurchaseCategory]=useState('all'),
    a = useAction(me.refresh),
    d = me.data,
    w = d?.wallet;
  return <UserLayout><div className="auc-account"><h2>Auction wallet & inbox</h2><p>Separate verified funds and non-cash bidding budgets. Your Marketplace cart and payments stay separate.</p><Feedback error={me.error || a.error} message={a.message} /><nav className="auc-nav"><Link to="/auction-hub">Browse auctions</Link><Link to="/auction-hub/studio">Seller studio</Link></nav>{me.loading && <p>Loading auction account…</p>}{d && <>{!w.handle ? <form className="auc-panel" onSubmit={e => {
          e.preventDefault();
          a.act('/profile', {
            handle
          });
        }}><h3>Choose your auction username</h3><p>Your username appears publicly when you bid, win or chat. Your contact details remain private.</p><Field label="Username" value={handle} onChange={e => setHandle(e.target.value)} minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" required /><Button type="submit" disabled={a.busy}>Create auction profile</Button></form> : <><BudgetCards wallet={w} budgets={d.budgets} showPractice={d.budgets?.practiceAllowed}/><div className="auc-tabs" role="group" aria-label="Auction account sections">{[['inbox', `Inbox / Wins (${d.unread})`], ['load', 'Load secure coins'], ['open','Open bidding budget'], ...(d.budgets?.practiceAllowed?[['practice','Practice budget']]:[]), ['history', 'Transactions']].map(([k, t]) => <Button key={k} aria-pressed={tab === k} kind={tab === k ? 'primary' : 'ghost'} onClick={() => setTab(k)}>{t}</Button>)}</div>{tab === 'load' && (d.enabled ? <><p className="auc-note">Unused verified coins remain available for bidding. Contact support for an unused-balance refund under the auction terms. Read the terms before sending a payment.</p><details><summary>Wallet and auction terms</summary><p>{d.terms}</p></details><ProofForm topup bank={d.bank} path="/topups" refresh={me.refresh} /></> : <p className="auc-note">Top-ups are currently paused.</p>)}{['open','practice'].includes(tab)&&cfg.data&&<section className="auc-panel"><BudgetForm key={tab} category={tab} budget={d.budgets?.[tab]} config={cfg.data} refresh={me.refresh}/></section>}{tab === 'inbox' && <><Select label="Auction category" value={purchaseCategory} onChange={e=>setPurchaseCategory(e.target.value)}><option value="all">All wins</option><option value="secure">Secure</option><option value="open">Open</option><option value="practice">Practice</option></Select>{d.purchases.filter(p=>purchaseCategory==='all'||categoryOf(p)===purchaseCategory).length ? d.purchases.filter(p=>purchaseCategory==='all'||categoryOf(p)===purchaseCategory).map(p => <Purchase key={p._id} p={p} bank={d.bank} communities={cfg.data?.communities} refresh={me.refresh} user={user} proofs={d.proofs} />) : <div className="auc-empty">Your winning bids and payment confirmations will appear here.</div>}</>}{tab === 'history' && <><h3>Transfer submissions</h3>{d.proofs.map(p => <div className="auc-panel auc-line" key={p._id}><div>{p.purpose === 'topup' ? 'Coin top-up' : 'Purchase payment'}<small>{date(p.createdAt)} · {p.reference}{p.note ? ` · ${p.note}` : ''}</small></div><div><b>{money(p.amountCents)}</b> <Badge>{p.status}</Badge></div></div>)}<h3>Recent bids</h3>{d.bids?.map(b => <div className="auc-line" key={b._id}><Link to={roomLink({_id:b.room,category:b.category})}>View auction · {date(b.createdAt)}</Link><b>{money(b.amountCents)}</b></div>)}<h3>Non-cash bidding budget history</h3>{d.budgetLedger?.map(l=><div className="auc-line" key={l._id}><div><CategoryBadge category={l.category}/><small>{l.kind.replaceAll('-',' ')} · {date(l.createdAt)}</small></div><div>{coins(l.available)} available<br/><small>{coins(l.reserved)} held · {coins(l.committed)} committed</small></div></div>)}<h3>Verified wallet ledger</h3>{d.ledger.map(l => <div className="auc-line" key={l._id}><div>{l.kind.replaceAll('-', ' ')}<small>{date(l.createdAt)}</small></div><div>{l.availableDelta >= 0 ? '+' : ''}{coins(l.availableDelta)} available<br /><small>{l.reservedDelta >= 0 ? '+' : ''}{coins(l.reservedDelta)} reserved</small></div></div>)}</>}</>}</>}</div></UserLayout>;
}

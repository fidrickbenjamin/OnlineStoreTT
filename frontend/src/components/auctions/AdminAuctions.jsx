import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../layout/AdminLayout';
import AdminSectionNav from '../layout/AdminSectionNav';
import { useData, useAction, request, Feedback, Button, Field, TextArea, Select, Stat, Badge, money, date, ROOT, methodName } from './AuctionUI';
import {CategoryBadge,categoryOf} from './AuctionBudget';
import { Capacity, HostingSettings, RoomManager } from './AuctionHosting';
import { HostControls } from './AuctionStudio';
import { uploadKey } from '../payments/mobankingApi';
function SettingsForm({
  settings,
  refresh
}) {
  const [v, setV] = useState({
      enabled: settings.enabled,
      openEnabled: !!settings.openEnabled, practiceEnabled:!!settings.practiceEnabled,
      openTerms:settings.openTerms||'',
      openCap:(settings.openCapCents??50000)/100,
      openMaxOutstanding:settings.openMaxOutstanding??3,
      openDefaultThreshold:settings.openDefaultThreshold??2,
      confirmOpenTerms:false,
      bank: settings.bank || {},
      terms: settings.terms || '',
      deposit: settings.depositCents / 100,
      commission: settings.commissionBps / 100,
      depositMode: settings.depositMode,
      methods: settings.methods || [],
      deadlineHours: settings.deadlineHours,
      confirmTerms: false
    }),
    a = useAction(refresh),
    edit = (k, val) => setV({
      ...v,
      [k]: val
    });
  return <form className="auc-panel" onSubmit={e => {
    e.preventDefault();
    a.act('/admin/settings', {
      ...v,
      revision: settings.revision
    }, 'PUT');
  }}><h3>Auction participation & payment settings</h3><p className="auc-note">Auction Hub is visible immediately. Monetary participation remains disabled until you configure the separate bank account and approved wallet terms. Existing auctions retain their original terms, commissions and deposit policy.</p><label className="auc-check"><input type="checkbox" checked={v.enabled} onChange={e => edit('enabled', e.target.checked)} /> Enable Secure Auctions and verified coin top-ups</label><div className="auc-form-grid">{[['name', 'Auction bank'], ['holder', 'Account holder'], ['number', 'Account number'], ['mobile', 'Mobile ID']].map(([k, label]) => <Field key={k} label={label} value={v.bank[k] || ''} onChange={e => edit('bank', {
        ...v.bank,
        [k]: e.target.value
      })} />)}<Field label="Required deposit (XCD)" type="number" min="1" max="1000" step=".01" value={v.deposit} onChange={e => edit('deposit', e.target.value)} required /><Field label="Default seller commission (%)" type="number" min="0" max="100" step=".01" value={v.commission} onChange={e => edit('commission', e.target.value)} required /><Field label="Payment deadline (hours)" type="number" min="1" max="168" value={v.deadlineHours} onChange={e => edit('deadlineHours', e.target.value)} required /><Select label="Reusable deposit settlement" value={v.depositMode} onChange={e => edit('depositMode', e.target.value)}><option value="apply">Apply to purchase balance</option><option value="release">Release after full payment</option></Select></div><h4>Available purchase payment arrangements</h4>{['NBD', 'COD', 'EXTERNAL'].map(m => <label className="auc-check" key={m}><input type="checkbox" checked={v.methods.includes(m)} onChange={e => edit('methods', e.target.checked ? [...v.methods, m] : v.methods.filter(x => x !== m))} /> {methodName(m)}</label>)}<TextArea label="Approved customer bidding and wallet terms (including unused balance refund process)" maxLength={4000} rows={8} value={v.terms} onChange={e => edit('terms', e.target.value)} />{v.enabled && <label className="auc-check"><input type="checkbox" checked={v.confirmTerms} onChange={e => edit('confirmTerms', e.target.checked)} /> I confirm that the auction banking arrangements, customer terms and reusable-deposit model have been reviewed and approved for use.</label>}<hr/><h3>Open Auctions — no upfront payment</h3><p className="auc-note">Open bidding credits are a declared spending budget. They cannot be redeemed, transferred to the Secure wallet or used to pay for winning items.</p><label className="auc-check"><input type="checkbox" checked={v.openEnabled} onChange={e=>edit('openEnabled',e.target.checked)}/> Enable Open Auctions</label><div className="auc-form-grid"><Field label="Maximum declared budget (XCD)" type="number" min="1" max="1000000" step=".01" required value={v.openCap} onChange={e=>edit('openCap',e.target.value)}/><Field label="Maximum active bids and outstanding wins" type="number" min="1" max="20" required value={v.openMaxOutstanding} onChange={e=>edit('openMaxOutstanding',e.target.value)}/><Field label="Non-payment incidents before suspension" type="number" min="1" max="10" required value={v.openDefaultThreshold} onChange={e=>edit('openDefaultThreshold',e.target.value)}/></div><TextArea label="Approved Open Auction responsible bidding terms" maxLength={4000} rows={7} value={v.openTerms} onChange={e=>edit('openTerms',e.target.value)} />{v.openEnabled&&<label className="auc-check"><input type="checkbox" checked={v.confirmOpenTerms} onChange={e=>edit('confirmOpenTerms',e.target.checked)}/> I approve the Open Auction terms and no-upfront-payment workflow.</label>}<hr/><h3>Private Practice Auctions</h3><label className="auc-check"><input type="checkbox" checked={v.practiceEnabled} onChange={e=>edit('practiceEnabled',e.target.checked)}/> Enable practice for approved test accounts</label><p className="auc-note">Simulated checkout only. Practice is hidden from public rooms and excluded from financial totals. Grant test access under Bidder access.</p><Feedback error={a.error} message={a.message} /><Button type="submit" disabled={a.busy}>Save auction settings</Button></form>;
}
function SellerReview({
  seller,
  refresh,
  liveCount=0
}) {
  const [status, setStatus] = useState(seller.status === 'Pending' ? 'Approved' : seller.status),
    [commission, setCommission] = useState(seller.commissionBps == null ? '' : seller.commissionBps / 100),
    [note, setNote] = useState(seller.note || ''),
    [maxLiveAuctions,setMaxLiveAuctions]=useState(seller.maxLiveAuctions??1),
    [secureAllowed,setSecureAllowed]=useState(seller.secureAllowed!==false),[openAllowed,setOpenAllowed]=useState(!!seller.openAllowed),[practiceAllowed,setPracticeAllowed]=useState(!!seller.practiceAllowed),
    [frequency, setFrequency] = useState(seller.settlementFrequency || 'immediate'),
    [bank, setBank] = useState(null),
    [bankError, setBankError] = useState(''),
    a = useAction(refresh);
  return <form className="auc-panel" onSubmit={e => {
    e.preventDefault();
    a.act(`/admin/sellers/${seller._id}`, {
      status,
      commission,
      note,
      frequency,secureAllowed,openAllowed,practiceAllowed,maxLiveAuctions
    });
  }}><h3>{seller.name} <Badge>{seller.status}</Badge></h3><p>{seller.user?.name} · {seller.user?.email} · {seller.phone}<br />{seller.pickup}, {seller.community}</p><p>{seller.description}</p><div className="auc-form-grid"><Select label="Approval decision" value={status} onChange={e => setStatus(e.target.value)}>{['Approved', 'Rejected', 'Suspended'].map(x => <option key={x}>{x}</option>)}</Select><Field label="Negotiated commission (%) — blank uses default" type="number" min="0" max="100" step="0.01" value={commission} onChange={e => setCommission(e.target.value)} /></div><Select label="Seller settlement frequency" value={frequency} onChange={e => setFrequency(e.target.value)}><option value="immediate">Immediately</option><option value="fortnightly">Fortnightly</option><option value="monthly">Monthly</option></Select><h4>Hosting allowance</h4><p>{liveCount} live · {seller.maxLiveAuctions??1} approved · {seller.hostingPreference==='single'?'Single room preference':'Approved allowance preference'}</p><Field label="Maximum simultaneous live auctions" type="number" min="1" max="10" required value={maxLiveAuctions} onChange={e=>setMaxLiveAuctions(e.target.value)}/><h4>Seller category permissions</h4><p className="auc-note">Approved sellers can prepare each selected category even when live participation is paused. Enable the category under Settings before it goes live. Practice seller approval covers hosting their own room; practice bidder access is separate.</p>{[[secureAllowed,setSecureAllowed,'Secure Auction'],[openAllowed,setOpenAllowed,'Open Auction'],[practiceAllowed,setPracticeAllowed,'Practice Auction']].map(([checked,set,label])=><label className="auc-check" key={label}><input type="checkbox" checked={checked} onChange={e=>set(e.target.checked)}/> {label}</label>)}<Field label="Review note" value={note} onChange={e => setNote(e.target.value)} /><Feedback error={a.error} /><Button type="submit" disabled={a.busy}>Save seller decision</Button><p>Bank details: {seller.bankSummary ? `${seller.bankSummary.account} · ${seller.bankSummary.verified ? 'Verified' : 'Unverified'}` : 'Not submitted'}</p>{seller.bankSummary && <Button kind="ghost" onClick={async () => {
      try {
        setBank(await request(`/admin/sellers/${seller._id}/bank`));
        setBankError('');
      } catch (e) {
        setBankError(e.message);
      }
    }}>Review private bank account</Button>}{bank?.bank && <div className="auc-note"><p>{bank.bank.holder} · {bank.bank.kind} · {bank.bank.account} · {bank.bank.mobileId}</p><Button kind="ghost" onClick={() => setBank(null)}>Hide bank details</Button>{!bank.bank.verified && <Button disabled={a.busy} onClick={async () => {
        if (window.confirm('Confirm that the seller owns this account and that the details are accurate.')) {
          if (await a.act(`/admin/sellers/${seller._id}/bank`, {
            verified: true,
            revision: bank.revision
          })) setBank(null);
        }
      }}>Verify account</Button>}</div>}<Feedback error={bankError} /></form>;
}
function ProofReview({
  p,
  refresh
}) {
  const [status, setStatus] = useState('Approved'),
    [verified, setVerified] = useState(false),
    [amount, setAmount] = useState(''),
    [note, setNote] = useState(''),
    a = useAction(refresh);
  return <article className="auc-panel"><h3>{p.purpose === 'topup' ? 'Coin top-up' : 'Auction payment'} · {money(p.amountCents)} <Badge>{p.status}</Badge></h3><p>{p.user?.name || 'Customer'} · {p.user?.email} · {date(p.createdAt)}</p><p>Transfer reference: <b>{p.reference}</b></p>{p.bankSnapshot?.number && <small>Expected receiving account: {p.bankSnapshot.name} · {p.bankSnapshot.holder} · {p.bankSnapshot.number}</small>}<a href={`${ROOT}/proofs/${p._id}`} target="_blank" rel="noreferrer">Open private payment screenshot ↗</a>{p.status === 'Pending' && <form onSubmit={e => {
      e.preventDefault();
      a.act(`/admin/proofs/${p._id}`, {
        status,
        verified,
        actualAmount: amount,
        note
      });
    }}><Select label="Review decision" value={status} onChange={e => setStatus(e.target.value)}><option>Approved</option><option>Rejected</option></Select>{status === 'Approved' && <><Field label="Actual bank amount received (XCD)" type="number" min="0" step=".01" required value={amount} onChange={e => setAmount(e.target.value)} /><label className="auc-check"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} /> I checked the actual bank transaction and have not credited it elsewhere.</label></>}<Field label="Review note / rejection reason" required={status === 'Rejected'} value={note} onChange={e => setNote(e.target.value)} /><Feedback error={a.error} /><Button type="submit" disabled={a.busy || (status === 'Approved' && !verified)}>Save review</Button></form>}{p.note && <small>{p.note}</small>}</article>;
}
function PurchaseOps({
  p,
  drivers,
  refresh
}) {
  const [action, setAction] = useState(''),
    [fee, setFee] = useState(''),
    [driverPay, setDriverPay] = useState(''),
    [driver, setDriver] = useState(''),
    [reference, setReference] = useState(''),
    [amount, setAmount] = useState(''),
    [verified, setVerified] = useState(false),
    [note, setNote] = useState(''),[nonPayment,setNonPayment]=useState(false),
    a = useAction(refresh),
    actions = [];
  if (!p.method && p.payment === 'Due' && p.fulfilment === 'delivery') actions.push(['quote', 'Set delivery quote']);
  if (p.method && p.payment === 'Due' && p.method !== 'NBD' && (p.method !== 'COD' || ['PickedUp', 'Delivered'].includes(p.stage))) actions.push(['payment', 'Record actual payment']);
  if (p.stage === 'Checkout' && (p.payment === 'Paid' || (p.method === 'COD' && p.payment === 'Due'))) actions.push(['ready', 'Mark ready']);
  if (p.stage === 'Ready' && p.fulfilment === 'delivery' && p.payment !== 'RefundPending') actions.push(['assign', 'Assign delivery driver']);
  if (p.stage === 'Assigned') actions.push(['pickup', 'Mark picked up']);
  if (p.stage === 'PickedUp' || (p.stage === 'Ready' && p.fulfilment === 'collection')) actions.push(['complete', 'Mark delivered / collected']);
  if (p.payment === 'Paid' && p.stage === 'Delivered' && !p.settledAt) actions.push(['settle', 'Record seller settlement']);
  if (p.stage === 'Delivered' && p.driver && !p.driverPaidAt) actions.push(['driverPay', 'Record driver payout']);
  if (p.payment === 'Due' && ['Won', 'Checkout', 'Ready'].includes(p.stage)) actions.push(['cancel', 'Cancel and release deposit']);
  if (p.payment === 'Paid' && ['Checkout', 'Ready'].includes(p.stage) && !p.driver && !p.settledAt) actions.push(['reserveRefund', 'Freeze paid order for refund']);
  if (p.payment === 'RefundPending') actions.push(['completeRefund', 'Record completed external refund'], ['cancelRefund', 'Unfreeze — no refund sent']);
  if(categoryOf(p)==='practice'){
    actions.length=0;
    if(p.payment==='Due'&&p.stage==='Checkout')actions.push(['practicePay','Simulate payment received']);
    if(p.payment==='Paid'&&['Checkout','Ready'].includes(p.stage))actions.push(['practiceComplete','Simulate collection']);
    if(p.payment==='Due'&&['Won','Checkout','Ready'].includes(p.stage))actions.push(['cancel','Cancel simulated purchase']);
  }
  const moneyAction = ['payment', 'settle', 'driverPay', 'completeRefund'].includes(action);
  return <article className="auc-panel"><CategoryBadge category={categoryOf(p)}/><h3>{p.item} <Badge>{p.stage}</Badge> <Badge>{p.payment}</Badge></h3><small>{p.reference} · @{p.handle} · {p.sellerName} · {p.user?.email}</small><div className="auc-form-grid"><Stat label="Winning bid" value={money(p.winningCents)} /><Stat label={categoryOf(p)==='secure'?'Deposit':'Non-cash commitment'} value={categoryOf(p)==='secure'?`${money(p.depositCents)} · ${p.depositState}`:`${money(p.winningCents)} · ${p.budgetState}`}/><Stat label="Seller net" value={money(p.sellerDueCents)} /><Stat label="Remaining payment" value={p.balanceCents == null ? 'Awaiting quote' : money(p.balanceCents)} /></div><p>{p.method ? methodName(p.method) : 'Payment arrangement not selected'} · Deadline {date(p.deadline)}{p.payoutRequestedAt ? ' · Seller requested payout' : ''}{p.settledAt ? ' · Seller paid' : ''}{p.driverPaidAt ? ' · Driver paid' : ''}</p>{p.address && <p>{p.address.name} · {p.address.phone}<br />{p.address.details}, {p.address.community}</p>}<p>Pickup: {p.pickup}, {p.community} · {p.fulfilment || 'Not selected'}{p.driverName ? ` · Driver: ${p.driverName}` : ''}</p>{actions.length > 0 && <form onSubmit={async e => {
      e.preventDefault();
      if (await a.act(`/admin/purchases/${p._id}`, {
        action,
        revision: p.revision,
        fee,
        driverPay,
        driver,
        reference,
        actualAmount: amount,
        verified,
        note,nonPayment
      })) {
        setAction('');
        setVerified(false);
        setReference('');
        setAmount('');setNonPayment(false);
      }
    }}><Select label="Purchase action" required value={action} onChange={e => {
        setAction(e.target.value);
        setVerified(false);
      }}><option value="">Choose action</option>{actions.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Select>{action === 'quote' && <div className="auc-form-grid"><Field label="Delivery customer fee (XCD)" type="number" min="0" step=".01" required value={fee} onChange={e => setFee(e.target.value)} /><Field label="Driver payout (XCD)" type="number" min="0" step=".01" required value={driverPay} onChange={e => setDriverPay(e.target.value)} /></div>}{action === 'assign' && <Select label="Approved driver" required value={driver} onChange={e => setDriver(e.target.value)}><option value="">Choose driver</option>{drivers.map(d => <option key={d._id} value={d._id}>{d.name} · {d.phone}</option>)}</Select>}{moneyAction && <><Field label={`Actual amount (XCD) — expected ${money(['payment', 'completeRefund'].includes(action) ? p.balanceCents : action === 'settle' ? p.sellerDueCents : p.driverCents)}`} type="number" step=".01" min="0" required value={amount} onChange={e => setAmount(e.target.value)} /><Field label="Transfer / collection reference" required value={reference} onChange={e => setReference(e.target.value)} /></>}{(moneyAction || ['cancel', 'cancelRefund'].includes(action)) && <label className="auc-check"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} /> {action === 'cancelRefund' ? 'I verified that no external refund was sent.' : action === 'cancel' ? 'I verified that no payment was received.' : 'I verified the actual funds or cash reconciliation.'}</label>}{categoryOf(p)==='open'&&action==='cancel'&&<label className="auc-check"><input type="checkbox" checked={nonPayment} onChange={e=>setNonPayment(e.target.checked)}/> Record this cancellation as customer non-payment (only after review).</label>}<Field label="Notes / reason" required={action === 'cancel'} value={note} onChange={e => setNote(e.target.value)} /><Feedback error={a.error} /><Button type="submit" disabled={a.busy || !action || ((moneyAction || action === 'cancelRefund') && !verified)}>Apply action</Button></form>}</article>;
}
function RefundRow({
  r,
  refresh
}) {
  const [reference, setReference] = useState(''),
    [verified, setVerified] = useState(false),
    a = useAction(refresh);
  return <article className="auc-panel"><div className="auc-line"><b>@{r.handle} · {money(r.amountCents)}</b><Badge>{r.status}</Badge></div>{r.status === 'Reserved' && <><p>Funds reserved. Verify the external bank transfer before completing this record. Cancel only if no external refund was issued.</p><Field label="External refund reference" value={reference} onChange={e => setReference(e.target.value)} /><label className="auc-check"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} /> I verified the actual external refund status.</label><div className="auc-inline"><Button disabled={!reference || !verified || a.busy} onClick={() => a.act('/admin/refund', {
          action: 'complete',
          id: r._id,
          reference,
          verified
        })}>Record completed transfer</Button><Button kind="ghost" disabled={!verified || a.busy} onClick={() => a.act('/admin/refund', {
          action: 'cancel',
          id: r._id,
          verified
        })}>Release reservation (no transfer)</Button></div><Feedback error={a.error} /></>}</article>;
}
function Refund({
  refresh,
  refunds
}) {
  const [v, setV] = useState({
      handle: '',
      amount: ''
    }),
    a = useAction(refresh),
    [k, setK] = useState(uploadKey());
  return <section className="auc-panel"><h3>Unused-balance refunds</h3><p>Reserve available coins before sending money externally. Once reserved, the coins cannot be used for bidding. Verify and record the transfer, or release the hold if no money was sent.</p><form onSubmit={async e => {
      e.preventDefault();
      if (await a.act('/admin/refund', {
        ...v,
        key: k,
        action: 'reserve'
      })) {
        setV({
          handle: '',
          amount: ''
        });
        setK(uploadKey());
      }
    }}><Field label="Auction username" value={v.handle} required onChange={e => setV({
        ...v,
        handle: e.target.value
      })} /><Field label="Refund amount (XCD)" type="number" min="1" step=".01" value={v.amount} required onChange={e => setV({
        ...v,
        amount: e.target.value
      })} /><Feedback error={a.error} /><Button type="submit" disabled={a.busy}>Reserve funds for refund</Button></form>{refunds?.map(r => <RefundRow key={r._id} r={r} refresh={refresh} />)}</section>;
}
function BidderAccess({data,refresh}){
  const [handle,setHandle]=useState(''),[action,setAction]=useState('allowPractice'),[note,setNote]=useState(''),a=useAction(refresh);
  return <section className="auc-panel"><h3>Bidder access and reliability</h3><p>Enter a registered auction username to grant or revoke practice access, suspend Open Auction bidding, or restore access after review. Restoration clears the non-payment incident counter; it does not cancel outstanding purchases or alter verified funds.</p><form onSubmit={async e=>{e.preventDefault();if(await a.act('/admin/bidders',{handle,action,note})){setNote('');setHandle('');}}}><Field label="Auction username" value={handle} required onChange={e=>setHandle(e.target.value)}/><Select label="Access action" value={action} onChange={e=>setAction(e.target.value)}><option value="allowPractice">Approve practice user</option><option value="revokePractice">Revoke practice access</option><option value="suspend">Suspend Open Auction bidding</option><option value="restore">Restore Open Auction bidding</option></Select><Field label="Reason" value={note} required onChange={e=>setNote(e.target.value)}/><Feedback error={a.error} message={a.message}/><Button type="submit" disabled={a.busy}>Save access decision</Button></form><h4>Approved practice accounts</h4><p>{data.practiceAccounts?.map(w=>'@'+w.handle).join(', ')||'No practice accounts approved yet.'}</p><h4>Recent Open Auction budgets</h4>{data.budgetAccounts?.map(b=><div className="auc-line" key={b._id}><div><b>@{b.handle||'unknown'} · {b.user?.name||'Customer'}</b><small>{b.user?.email} · {b.suspended?'Suspended':'Active'} · {b.defaults} non-payment incidents · {b.paidCount} paid wins</small></div><div>{money(b.available)} available<br/><small>{money(b.committed)} committed</small></div></div>)}</section>;
}
export default function AdminAuctions() {
  const d = useData('/admin'),
    data = d.data,
    [tab, setTab] = useState('overview'),
    [room, setRoom] = useState(''),
    [search, setSearch] = useState('');
  const match = x => JSON.stringify(x).toLowerCase().includes(search.toLowerCase()),
    selected = data?.rooms.find(r => r._id === room);
  return <AdminLayout><div className="auc-account"><h2>Auction Operations Centre</h2><p>Wallets, sellers, livestreams, independent purchase records and financial reconciliation.</p><Link to="/auction-hub">Open public Auction Hub ↗</Link><Feedback error={d.error} />{d.loading && <p>Loading auction operations…</p>}{data && <><AdminSectionNav label="Auction section" sections={[['overview', 'Overview'], ['settings', 'Settings'], ['sellers', 'Sellers'], ['rooms', 'Auctions'], ['proofs', 'Payment evidence'], ['purchases', 'Purchases & payouts'], ['bidders','Bidder access'], ['audit', 'Audit & refunds']]} value={tab} onChange={key=>{setTab(key);setSearch('');}} onRefresh={d.refresh} refreshing={d.loading}/>{tab === 'overview' && <><Capacity hosting={data.hosting}/><div className="auc-category-grid tt-admin-auction-categories">{['secure','open'].map(category=><section key={category} className="auc-panel"><CategoryBadge category={category}/><div className="auc-stats"><Stat label="Verified item sales" value={money(data.revenueByCategory?.[category]?.paidSales)}/><Stat label="Unpaid winning bids" value={money(data.revenueByCategory?.[category]?.unpaid)}/><Stat label="Verified commission" value={money(data.revenueByCategory?.[category]?.commission)}/></div></section>)}</div><div className="auc-stats tt-admin-auction-totals"><Stat label="Verified gross sales" value={money(data.revenue.paidSales)} /><Stat label="Seller commission earned" value={money(data.revenue.commission)} /><Stat label="Delivery contribution" value={money(data.revenue.deliveryContribution)} /><Stat label="Unpaid winning bids (gross)" value={money(data.revenue.unpaid)} /><Stat label="Available wallet credits (liability)" value={money(data.walletTotals.available)} /><Stat label="Reserved wallet credits (liability)" value={money(data.walletTotals.reserved)} /><Stat label="Eligible seller settlements" value={money(data.revenue.sellerOutstanding)} /><Stat label="Pending evidence (recent 200)" value={data.proofs.filter(p => p.status === 'Pending').length} /></div><p className="auc-note">Verified sales and wallet liabilities are separate. The contribution figures exclude refunds, tax and other operating expenses. Seller settlements become eligible only after payment and fulfilment.</p></>}{tab === 'settings' && <><HostingSettings key={`hosting-${data.settings.revision}`} settings={data.settings} hosting={data.hosting} refresh={d.refresh}/><SettingsForm key={data.settings.revision} settings={data.settings} refresh={d.refresh}/></>} {['sellers', 'rooms', 'proofs', 'purchases'].includes(tab) && <Field label="Search displayed records" value={search} onChange={e => setSearch(e.target.value)} />} {tab === 'sellers' && data.sellers.filter(match).map(s => <SellerReview key={s._id} seller={s} refresh={d.refresh} liveCount={data.hosting?.sellerLiveCounts?.[s._id]||0} />)}{tab === 'rooms' && <><Capacity hosting={data.hosting}/><RoomManager rooms={data.rooms.filter(match)} selected={room} onSelect={setRoom}/>{selected && <HostControls key={selected._id} room={selected} refresh={d.refresh} hosting={data.hosting} participation={data.settings}/>}</>}{tab === 'proofs' && data.proofs.filter(match).map(p => <ProofReview key={p._id} p={p} refresh={d.refresh} />)}{tab === 'purchases' && data.purchases.filter(match).map(p => <PurchaseOps key={p._id} p={p} drivers={data.drivers} refresh={d.refresh} />)}{tab==='bidders'&&<BidderAccess data={data} refresh={d.refresh}/>} {tab === 'audit' && <><Refund refresh={d.refresh} refunds={data.refunds} /><h3>Recent administrative actions</h3>{data.audit.map(r => <div className="auc-line" key={r._id}><div>{r.action}<small>{r.target} · {r.detail}</small></div><small>{date(r.createdAt)}</small></div>)}</>}</>}</div></AdminLayout>;
}

import crypto from 'node:crypto';
import { AuctionSettings, AuctionWallet, AuctionLedger, AuctionSeller, AuctionRoom, AuctionBid, AuctionChat, AuctionPurchase, AuctionProof, AuctionAudit, AuctionReconciliation, AuctionRefund, AuctionBudget, AuctionBudgetLedger } from './models.js';
import { tx, config, requireOpen, auctionHubEnabled, requirePracticeRoomViewer, audit, adjust, same, id, key, amount, lotFields, videoId, hostRoom, settleExpired, nextBid, due, bid } from './engine.js';
import { categoryOf, categoryFilter, categoryInput, categoryEnabled, sellerAllowed, practiceAllowed, requirePractice, PRACTICE_TERMS, budgetView, loadBudget, finishBudgetPurchase, releaseLeader } from './budgets.js';
import { lockHosting, assertCanStart, assertVideoAvailable, effectiveSellerLimit, hostingInteger, hostingSummary, prioritizedRooms, scheduleWarning } from './hosting.js';
import { fail, text, integer } from '../hubs/rules.js';
import { fullAdmin } from '../hubs/permissions.js';
import { Driver, Settings } from '../hubs/models.js';
import { communityRate } from '../hubs/deliveryAreas.js';
import { seedCommunities, findCommunity } from '../services/communityDirectory.js';
import { decodeProof } from '../utils/orderRules.js';
import { queueMail } from '../services/mailOutbox.js';
import User from '../models/user.js';
import { uploadImage } from '../hubs/catalogueTools.js';
import { sealBank, openBank, maskBank, bankFields } from '../hubs/partnerAccess.js';
const json = (res, v) => res.json(v),
  str = v => String(v || ''),
  reference = v => text(v, 120),
  requireReference = v => {
    const r = reference(v);
    if (r.length < 3) fail('Enter the actual payment or reconciliation reference.');
    return r;
  };
const refKey = v => v.toLowerCase().replace(/[^a-z0-9]/g, '');
async function reconcile(s, direction, ref, value, target, actor) {
  const normalized = refKey(ref);
  if (normalized.length < 3) fail("Enter a verifiable reconciliation reference.");
  if (await AuctionReconciliation.exists({
    direction,
    referenceKey: normalized
  }).session(s)) fail("This transaction reference was already reconciled.", 409);
  try {
    await AuctionReconciliation.create([{
      direction,
      referenceKey: normalized,
      reference: ref,
      target: String(target),
      amountCents: value,
      actor
    }], {
      session: s
    });
  } catch (e) {
    if (e.code === 11000) fail("This transaction reference was already reconciled.", 409);
    throw e;
  }
}
const sellerOf = async (user, s) => AuctionSeller.findOne({
  user: user._id
}).session(s || null);
const sellerView = s => {
  if (!s) return null;
  const v = s.toObject();
  v.bankSummary = maskBank(v.bank);
  delete v.bank;
  return v;
};
const sellerApproved = async (user, s) => {
  const x = await sellerOf(user, s);
  if (x?.status !== 'Approved') fail('An approved auction seller account is required.', 403);
  return x;
};
const walletPublic = w => ({
  handle: w?.handle || '',
  available: w?.available || 0,
  reserved: w?.reserved || 0
});
const proofMeta = p => ({
  _id: p._id,
  purpose: p.purpose,
  purchase: p.purchase,
  user: p.user,
  amountCents: p.amountCents,
  reference: p.reference,
  status: p.status,
  note: p.note,
  createdAt: p.createdAt,
  reviewedAt: p.reviewedAt,
  bankSnapshot: p.bankSnapshot
});
const publicLot = l => ({
  _id: l._id,
  name: l.name,
  description: l.description,
  image: l.image,
  condition: l.condition,
  state: l.state,
  startCents: l.startCents,
  incrementCents: l.incrementCents,
  depositCents: l.depositCents,
  duration: l.duration,
  antiSnipe: l.antiSnipe,
  maxExtensions: l.maxExtensions,
  extensions: l.extensions,
  currentCents: l.currentCents,
  leaderHandle: l.leaderHandle,
  endAt: l.endAt,
  remainingMs: l.remainingMs,
  finishedAt: l.finishedAt,
  attempt: l.attempt ?? 1,
  rerunOf: l.rerunOf,
  rerunTo: l.rerunTo,
  nextCents: nextBid(l),
  reserveMet: !!l.leader && l.currentCents >= l.reserveCents
});
const publicRoom = r => ({
  _id: r._id,
  title: r.title,
  category: categoryOf(r),
  description: r.description,
  sellerName: r.sellerName,
  videoId: r.videoId,
  scheduledAt: r.scheduledAt,
  plannedDurationMinutes: r.plannedDurationMinutes ?? 60,
  awaitingActivation: !!r.awaitingActivation,
  status: r.status,
  activeLot: r.activeLot,
  revision: r.revision,
  lots: r.lots.map(publicLot),
  terms: r.terms,
  depositMode: r.depositMode,
  methods: r.methods,
  community: r.community
});
const ownPurchase = async (req, s) => {
  const p = await AuctionPurchase.findById(id(req.params.id)).session(s || null);
  if (!p || !same(p.user, req.user._id)) fail('Auction purchase not found.', 404);
  return p;
};
const purchaseView = (p, staff = false) => {
  const v = p.toObject ? p.toObject() : p;
  const out = {
    ...v,
    balanceCents: due(v),
    reference: `TT-AUC-${String(v._id).slice(-8).toUpperCase()}`
  };
  if (!staff) {
    delete out.sellerDueCents;
    delete out.commissionCents;
    delete out.driverCents;
    delete out.driverReference;
    delete out.settlementReference;
    delete out.settledBy;
    delete out.paidBy;
    delete out.notes;
  }
  return out;
};
const sellerPurchase = p => ({
  _id: p._id,
  room: p.room,
  item: p.item,
  category: categoryOf(p),
  handle: p.handle,
  winningCents: p.winningCents,
  commissionCents: p.commissionCents,
  sellerDueCents: p.sellerDueCents,
  payment: p.payment,
  stage: p.stage,
  settledAt: p.settledAt,
  payoutRequestedAt: p.payoutRequestedAt,
  settlementReference: p.settlementReference,
  wonAt: p.wonAt,
  fulfilment: p.fulfilment
});
const notice = (p, message, by) => {
  p.notes.push({
    message,
    at: new Date(),
    by
  });
  p.revision++;
};
const validCommunity = v => {
  const c = findCommunity(seedCommunities(), text(v, 80));
  if (!c) fail('Choose a valid community in Dominica.');
  return c.name;
};
export async function publicConfig(req, res) {
  const c = await config();
  json(res, {
    enabled: c.enabled,
    openEnabled: c.openEnabled, practiceEnabled: c.practiceEnabled, hubEnabled:await auctionHubEnabled(),
    openTerms: c.openTerms, openCapCents: c.openCapCents,
    termsRevision: c.openTermsRevision||0, practiceTerms: PRACTICE_TERMS,
    depositCents: c.depositCents,
    depositMode: c.depositMode,
    terms: c.terms,
    methods: c.methods,
    communities: seedCommunities().map(x => x.name)
  });
}
export async function list(req, res) {
  const rooms = await prioritizedRooms({category:{$ne:'practice'},awaitingActivation:{$ne:true}},50,['Scheduled','Ended']);
  json(res, {
    rooms: rooms.map(publicRoom)
  });
}
export async function snapshot(roomId) {
  id(roomId);
  const won = await settleExpired(roomId);
  if (won) void emailWinner(won);
  const r = await AuctionRoom.findById(roomId);
  if (!r) fail('Auction not found.', 404);
  const bids = await AuctionBid.find({
    room: r._id,
    ...(r.activeLot ? {
      lot: r.activeLot
    } : {})
  }).sort({
    createdAt: -1,
    _id: -1
  }).limit(20).select('handle amountCents createdAt lot').lean();
  const chat = await AuctionChat.find({
    room: r._id,
    hidden: false
  }).sort({
    createdAt: -1
  }).limit(40).select('handle message createdAt').lean();
  return {
    room: publicRoom(r),
    bids,
    chat: chat.reverse(),
    serverNow: Date.now()
  };
}
export async function room(req, res) {
  if (!(await AuctionRoom.exists({_id:id(req.params.id),category:{$ne:'practice'},awaitingActivation:{$ne:true}}))) fail('Auction not found.',404);
  json(res, await snapshot(req.params.id));
}
export async function practiceRoom(req,res) {
  const r=await AuctionRoom.findOne({_id:id(req.params.id),category:'practice',awaitingActivation:{$ne:true}});
  if(!r) fail('Practice auction not found.',404);
  await requirePracticeRoomViewer(r,req.user);
  json(res,await snapshot(r._id));
}
export async function practiceRooms(req,res) {
  await requirePractice(req.user);
  const rooms=await prioritizedRooms({category:'practice',awaitingActivation:{$ne:true}},50,['Scheduled','Ended']);
  json(res,{rooms:rooms.map(publicRoom)});
}
export async function hostView(req,res) {
  const r=await AuctionRoom.findById(id(req.params.id));
  await hostRoom(r,req.user,null,'operator');
  json(res,await snapshot(r._id));
}
async function budgetAccount(user) {
  const rows=await AuctionBudget.find({user:user._id}).lean();
  return {open:budgetView(rows.find(b=>b.category==='open')),practice:budgetView(rows.find(b=>b.category==='practice')),practiceAllowed:await practiceAllowed(user)};
}
export async function setBudget(req,res) {
  const v=req.body, category=categoryInput(v.category);
  if(category==='secure') fail('Verified coins require actual payment verification.');
  if(v.terms!==true) fail('Accept the responsible bidding terms before setting a budget.');
  const b=await tx(async s=>{
    const c=await requireOpen(s,category);
    if(category==='practice') await requirePractice(req.user,s);
    const w=await AuctionWallet.findById(req.user._id).session(s);
    if(!w?.handle) fail('Choose an auction username first.');
    if(v.termsRevision!==(c.openTermsRevision||0)) fail('Auction terms changed. Refresh and review them.',409);
    const total=amount(v.amount,100,category==='practice'?100000000:c.openCapCents);
    return loadBudget(s,req.user._id,category,total,c,integer(v.revision,0,1e9));
  });
  json(res,{budget:budgetView(b)});
}

export async function placeBid(req, res) {
  json(res, await bid(req.user, req.params.id, req.body));
}
export async function me(req, res) {
  const u = req.user._id;
  const [wallet, ledger, seller, purchases, proofs, bids] = await Promise.all([AuctionWallet.findById(u), AuctionLedger.find({
    user: u
  }).sort({
    createdAt: -1
  }).limit(120).lean(), sellerOf(req.user), AuctionPurchase.find({
    user: u
  }).sort({
    createdAt: -1
  }).limit(100), AuctionProof.find({
    user: u
  }).sort({
    createdAt: -1
  }).limit(100), AuctionBid.find({
    user: u
  }).sort({
    createdAt: -1
  }).limit(100).select("room lot amountCents createdAt category").lean()]);
  const c = await config();
  json(res, {
    wallet: walletPublic(wallet),
    budgets: await budgetAccount(req.user),
    budgetLedger: await AuctionBudgetLedger.find({user:u}).sort({createdAt:-1}).limit(100).lean(),
    ledger,
    bids,
    seller,
    purchases: purchases.map(p => purchaseView(p)),
    proofs: proofs.map(proofMeta),
    bank: c.bank,
    terms: c.terms,
    enabled: c.enabled,
    unread: purchases.filter(p => !p.readAt).length
  });
}
export async function wallet(req, res) {
  json(res, {
    wallet: walletPublic(await AuctionWallet.findById(req.user._id)),
    budgets: await budgetAccount(req.user)
  });
}
export async function profile(req, res) {
  const handle = text(req.body.handle, 24);
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(handle)) fail('Choose a username using 3–24 letters, numbers or underscores.');
  try {
    const w = await tx(async s => {
      const existing = await AuctionWallet.findById(req.user._id).session(s);
      if (existing?.handle && existing.handleKey === handle.toLowerCase()) return existing;
      if (existing?.handle && existing.handleKey !== handle.toLowerCase()) fail('Your public auction username is already set. Contact admin to change it.', 409);
      return AuctionWallet.findOneAndUpdate({
        _id: req.user._id
      }, {
        $set: {
          handle,
          handleKey: handle.toLowerCase()
        },
        $setOnInsert: {
          available: 0,
          reserved: 0
        }
      }, {
        upsert: true,
        new: true,
        session: s
      });
    });
    json(res, {
      wallet: walletPublic(w)
    });
  } catch (e) {
    if (e.code === 11000) fail('That username is already taken.', 409);
    throw e;
  }
}
export async function applySeller(req, res) {
  const v = req.body,
    name = text(v.name, 100),
    description = text(v.description, 1200),
    phone = text(v.phone, 40),
    pickup = text(v.pickup, 180),
    community = validCommunity(v.community);
  if (!name || !description || !phone || !pickup || v.terms !== true) fail('Complete the business details and accept the seller requirements.');
  const seller = await tx(async s => {
    const existing = await sellerOf(req.user, s);
    if (existing && ['Approved', 'Suspended'].includes(existing.status)) fail('Contact admin to change approved or suspended seller details.', 409);
    return AuctionSeller.findOneAndUpdate({
      user: req.user._id
    }, {
      $set: {
        name,
        description,
        phone,
        pickup,
        community,
        status: 'Pending'
      }
    }, {
      upsert: true,
      new: true,
      session: s
    });
  });
  json(res, {
    seller
  });
}
export async function studio(req,res) {
  const user=req.user;
  const [seller,practice,settings,assignments]=await Promise.all([
    AuctionSeller.findOne({user:user._id}).select('+bank'),
    practiceAllowed(user),config(),prioritizedRooms({operators:user._id},60,['Scheduled'])
  ]);
  const delegated=assignments.filter(r=>!same(r.seller,seller?._id)&&(categoryOf(r)!=='practice'||practice));
  const owners=await AuctionSeller.find({_id:{$in:delegated.map(r=>r.seller)},status:'Approved'});
  const assignedRooms=delegated.filter(r=>{const owner=owners.find(o=>same(o._id,r.seller));return owner&&sellerAllowed(owner,categoryOf(r));}).map(publicRoom);
  const hosting=await hostingSummary(settings,seller);
  if(!seller) return json(res,{practiceAllowed:practice,seller:null,rooms:[],assignedRooms,purchases:[],hosting:{platformLive:hosting.platformLive,platformLimit:hosting.platformLimit}});
  const [rooms,sales,counts]=await Promise.all([
    prioritizedRooms({seller:seller._id},60),
    AuctionPurchase.find({seller:seller._id}).sort({createdAt:-1}).limit(150),
    AuctionRoom.aggregate([{$match:{seller:seller._id}},{$group:{_id:'$status',count:{$sum:1}}}])
  ]);
  json(res,{seller:sellerView(seller),practiceAllowed:practice,rooms,assignedRooms,hosting:{...hosting,statusCounts:Object.fromEntries(counts.map(r=>[r._id,r.count]))},purchases:sales.map(sellerPurchase)});
}
export async function saveSellerHosting(req,res) {
  const preference=req.body.preference;
  if(!['single','approved'].includes(preference)) fail('Choose a hosting preference.');
  const seller=await tx(async s=>{
    await lockHosting(s);
    const seller=await sellerApproved(req.user,s);
    seller.hostingPreference=preference;
    if(await AuctionRoom.countDocuments({seller:seller._id,status:'Live'}).session(s)>effectiveSellerLimit(seller)) fail('End additional live rooms before switching to single hosting.',409);
    await seller.save({session:s});
    await audit(s,req.user._id,'seller-hosting-preference',seller._id,preference);
    return seller;
  });
  json(res,{seller:sellerView(seller)});
}
export async function saveSellerBank(req, res) {
  const fields = bankFields(req.body);
  const seller = await tx(async s => {
    const d = await sellerApproved(req.user, s);
    await AuctionSeller.updateOne({
      _id: d._id
    }, {
      $set: {
        bank: sealBank(fields)
      }
    }, {
      session: s
    });
    await audit(s, req.user._id, 'seller-bank-updated', d._id);
    return AuctionSeller.findById(d._id).select('+bank').session(s);
  });
  json(res, {
    seller: sellerView(seller)
  });
}
export async function sellerBank(req, res) {
  const d = await AuctionSeller.findById(id(req.params.id)).select('+bank');
  if (!d) fail('Seller not found.', 404);
  json(res, {
    bank: openBank(d.bank),
    revision: d.updatedAt?.getTime()
  });
}
export async function verifySellerBank(req, res) {
  if (req.body.verified !== true) fail('Confirm account ownership and details before verification.');
  const d = await tx(async s => {
    const d = await AuctionSeller.findById(id(req.params.id)).select('+bank').session(s);
    if (!d?.bank?.accountCipher || d.status !== 'Approved') fail('Approved seller bank details required.');
    if (!same(req.body.revision, d.updatedAt?.getTime())) fail('Bank details changed. Reopen and verify the current information.', 409);
    d.bank = {
      ...d.bank,
      verifiedAt: new Date(),
      verifiedBy: req.user._id
    };
    await d.save({
      session: s
    });
    await audit(s, req.user._id, 'seller-bank-verified', d._id);
    return d;
  });
  json(res, {
    seller: sellerView(d)
  });
}
export async function uploadLotPhoto(req, res) {
  const seller = await sellerApproved(req.user);
  req.catalogueBusiness = seller._id;
  return uploadImage(req, res);
}
export async function createRoom(req, res) {
  const v = req.body, category=categoryInput(v.category ?? 'secure');
  const result = await tx(async s => {
    const seller=await sellerApproved(req.user,s);
    if(!sellerAllowed(seller,category)) fail('Admin has not approved this auction category for your seller account.',403);
    const c=await config(s);
    const awaitingActivation=!categoryEnabled(c,category)||!(await auctionHubEnabled(s));
    const title = text(v.title, 100),
      description = text(v.description, 1000),
      scheduledAt = new Date(v.scheduledAt);
    if (!title || !description || !Number.isFinite(scheduledAt.getTime())) fail('Complete auction title, description and schedule.');
    if (!Array.isArray(v.lots) || !v.lots.length || v.lots.length > 40) fail('Add 1–40 products to the auction.');
    const lots = v.lots.map(l => lotFields(l, {depositCents:category==='secure'?c.depositCents:0}));
    if (lots.some(l => l.startCents < l.depositCents)) fail('The starting price must be at least the refundable bidding deposit.');
    const plannedDurationMinutes=hostingInteger(v.plannedDurationMinutes??60,10,480);
    const warning=await scheduleWarning(s,seller,scheduledAt,plannedDurationMinutes);
    const [r] = await AuctionRoom.create([{
      seller: seller._id,
      sellerName: seller.name,
      category,
      title,
      description,
      videoId: videoId(v.videoId),
      scheduledAt,
      plannedDurationMinutes,
      awaitingActivation,
      lots,
      commissionBps: category==='practice'?0:(seller.commissionBps ?? c.commissionBps),
      depositMode: category==='secure'?c.depositMode:'none',
      deadlineHours: c.deadlineHours,
      methods: category==='practice'?['SIMULATED']:c.methods,
      terms: category==='secure'?c.terms:category==='open'?c.openTerms:PRACTICE_TERMS,
      pickup: seller.pickup,
      community: seller.community
    }], {
      session: s
    });
    await audit(s, req.user._id, 'room-created', r._id);
    return {room:r,scheduleWarning:warning};
  });
  json(res,result);
}
export async function control(req, res) {
  const v = req.body,
    roomId = id(req.params.id);
  const r = await tx(async s => {
    const action=v.action;
    if(['start','end','cancel','video'].includes(action)) await lockHosting(s);
    const r=await AuctionRoom.findById(roomId).session(s);
    const role=await hostRoom(r,req.user,s,['video','start','openLot','rerunLot','pause','resume','extend','end'].includes(action)?'operator':'owner');
    const l=r.lots.id(r.activeLot),now=Date.now();
    let auditDetail;
    if (action === 'video') {
      if (!['Scheduled', 'Live'].includes(r.status)) fail('Auction already ended.');
      const video=videoId(v.videoId);
      if(r.status==='Live'){
        if(!video&&categoryOf(r)!=='practice') fail('Live auctions require a video.');
        await assertVideoAvailable(s,r,video);
      }
      r.videoId=video;
    } else if (action === 'addLot') {
      if (r.status !== 'Scheduled' || r.lots.length >= 40) fail('Only scheduled auctions can add up to 40 products.');
      const c = await config(s),
        newLot = lotFields(v.lot, {
          ...c.toObject(),
          depositCents: r.lots[0].depositCents
        });
      if (newLot.startCents < newLot.depositCents) fail('The starting price must cover the deposit.');
      r.lots.push(newLot);
    } else if (action === 'removeLot') {
      if (r.status !== 'Scheduled' || r.lots.length <= 1) fail('Only scheduled auctions can remove products and must retain one.');
      const target = r.lots.id(id(v.lot));
      if (!target) fail('Product not found.', 404);
      r.lots.pull(target._id);
    } else if (action === 'start') {
      const settings=await requireOpen(s,categoryOf(r));
      const seller=await AuctionSeller.findById(r.seller).session(s);
      if(!seller||seller.status!=='Approved'||!sellerAllowed(seller,categoryOf(r))) fail('Seller is not approved for this category.',403);
      if (r.status !== 'Scheduled') fail('Auction has already started or ended.');
      if (!r.videoId && categoryOf(r)!=='practice') fail('Attach the YouTube Live video before starting.');
      await assertCanStart(s,r,seller,settings);
      if(r.awaitingActivation){
        // A room prepared while participation was paused has no approved launch snapshot yet.
        const category=categoryOf(r), deposit=category==='secure'?settings.depositCents:0;
        if(r.lots.some(l=>l.startCents<deposit)) fail('The approved deposit now exceeds an item starting price. Update the product queue before starting.',409);
        for(const l of r.lots) l.depositCents=deposit;
        r.commissionBps=category==='practice'?0:(seller.commissionBps??settings.commissionBps);
        r.depositMode=category==='secure'?settings.depositMode:'none';
        r.deadlineHours=settings.deadlineHours;
        r.methods=category==='practice'?['SIMULATED']:settings.methods;
        r.terms=category==='secure'?settings.terms:category==='open'?settings.openTerms:PRACTICE_TERMS;
        r.awaitingActivation=false;
      }
      r.status = 'Live';
    } else if (action === 'openLot' || action === 'rerunLot') {
      await requireOpen(s,categoryOf(r));
      if (r.status !== 'Live' || l || r.activeLot) fail('Wait for the active lot to finish before starting another lot.',409);
      const source=r.lots.id(id(v.lot));
      let target=source;
      if(action==='rerunLot'){
        if(!source || source.state!=='Unsold' || source.rerunTo || source.result) fail('Only an unsold lot with no previous rerun can be restarted.',409);
        if(r.lots.length>=200) fail('This room has reached its lot attempt limit. Start a new auction to continue.',409);
        if(await AuctionPurchase.exists({room:r._id,lot:source._id}).session(s)) fail('This lot already has a purchase record and cannot be rerun.',409);
        // A fresh subdocument ID isolates the round, so stale bids cannot affect it.
        // The previous round was settled already; never release its wallet hold twice.
        target=r.lots.create({
          name:source.name,description:source.description,image:source.image,condition:source.condition,
          startCents:source.startCents,incrementCents:source.incrementCents,reserveCents:source.reserveCents,
          depositCents:source.depositCents,duration:source.duration,antiSnipe:source.antiSnipe,maxExtensions:source.maxExtensions,
          attempt:(source.attempt??1)+1,rerunOf:source._id,extensions:0
        });
        r.lots.push(target);
        // Resolve the stored subdocument to ensure updates are tracked by Mongoose.
        target=r.lots.id(target._id);
        source.rerunTo=target._id;
        auditDetail=`Previous attempt ${source._id}; new attempt ${target._id}`;
      } else {
        if(!target || target.state!=='Queued') fail('Choose an unsold queued item.',409);
      }
      target.state = 'Active';
      target.endAt = new Date(now + target.duration * 1000);
      r.activeLot = target._id;
      r.activeDeadline = target.endAt;
    } else if (action === 'pause') {
      if (!l || l.state !== 'Active' || l.endAt.getTime() <= now) fail('No active countdown to pause.');
      l.state = 'Paused';
      l.remainingMs = l.endAt.getTime() - now;
      l.endAt = undefined;
      r.activeDeadline = undefined;
    } else if (action === 'resume') {
      await requireOpen(s,categoryOf(r));
      if (!l || l.state !== 'Paused') fail('No paused lot.');
      l.state = 'Active';
      l.endAt = new Date(now + Math.max(1000, l.remainingMs));
      r.activeDeadline = l.endAt;
      l.remainingMs = undefined;
    } else if (action === 'extend') {
      if (!l || l.state !== 'Active' || l.endAt.getTime() <= now) fail('No active countdown.');
      l.endAt = new Date(l.endAt.getTime() + integer(v.seconds, 5, 120) * 1000);
      r.activeDeadline = l.endAt;
    } else if (action === 'end') {
      if (l || r.status !== 'Live') fail('Finish the active lot before ending the stream.');
      r.status = 'Ended';
    } else if (action === 'cancel') {
      if (!fullAdmin(req.user) && l) fail('Ask an administrator to cancel an active lot.', 403);
      if (!['Scheduled', 'Live'].includes(r.status)) fail('Auction already ended.');
      if (l?.leader) { if(categoryOf(r)==='secure') await adjust(s,l.leader,l.depositCents,-l.depositCents,'auction-cancelled',l._id,req.user._id); else await releaseLeader(s,r,l,'auction-cancelled',req.user._id); }
      if (l) {
        l.state = 'Cancelled';
        l.endAt = undefined;
      }
      r.activeLot = undefined;
      r.activeDeadline = undefined;
      r.status = 'Cancelled';
    } else fail('Unknown auction control.');
    r.revision++;
    await r.save({
      session: s
    });
    await audit(s, req.user._id, `room-${action}`, r._id, auditDetail);
    return role==='owner'?r:publicRoom(r);
  });
  json(res, {
    room: r
  });
}
export async function chat(req, res) {
  const message = text(req.body.message, 240);
  if (!message) fail('Enter a message.');
  await tx(async s => {
    const r = await AuctionRoom.findById(id(req.params.id)).session(s);
    if (r) {await requireOpen(s,categoryOf(r));if(categoryOf(r)==='practice') await requirePracticeRoomViewer(r,req.user,s);}
    if (!r || r.status !== 'Live') fail('Chat is available during a live auction.');
    if (r.muted.some(x => same(x, req.user._id))) fail('You have been muted in this auction.', 403);
    const w = await AuctionWallet.findById(req.user._id).session(s);
    if (!w?.handle) fail('Choose a public username first.');
    await AuctionChat.create([{
      room: r._id,
      user: req.user._id,
      handle: w.handle,
      message
    }], {
      session: s
    });
  });
  json(res, {
    ok: true
  });
}
export async function moderate(req, res) {
  await tx(async s => {
    const r = await AuctionRoom.findById(id(req.params.id)).session(s);
    await hostRoom(r, req.user, s, true);
    const v = req.body;
    if(!['Scheduled','Live'].includes(r.status)) fail('This auction has ended.',409);
    if (v.action === 'hide') {
      const x = await AuctionChat.findOneAndUpdate({
        _id: id(v.message),
        room: r._id
      }, {
        $set: {
          hidden: true
        }
      }, {
        session: s
      });
      if (!x) fail('Message not found.', 404);
    } else if (['mute', 'unmute', 'moderator', 'removeModerator','operator','removeOperator'].includes(v.action)) {
      const w = await AuctionWallet.findOne({
        handleKey: text(v.handle, 24).toLowerCase()
      }).session(s);
      if (!w) fail('Username not found.', 404);
      if (v.action === 'mute') {
        if (r.lots.id(r.activeLot)?.leader && same(r.lots.id(r.activeLot).leader, w._id)) fail('Cannot restrict the current leading bidder until this lot ends.');
        r.muted.addToSet(w._id);
      }
      if (v.action === 'unmute') r.muted.pull(w._id);
      if (['moderator','removeModerator','operator','removeOperator'].includes(v.action)) {
        await hostRoom(r,req.user,s);
        const operator=['operator','removeOperator'].includes(v.action);
        const roster=operator?r.operators:r.moderators;
        if(['operator','moderator'].includes(v.action)){
          if(same(r.lots.id(r.activeLot)?.leader,w._id) || await AuctionBid.exists({room:r._id,user:w._id}).session(s)) fail('Someone who has already bid in this room cannot join its staff.');
          if(categoryOf(r)==='practice') await requirePractice({_id:w._id},s);
          if(roster.length>=(operator?5:10)&&!roster.some(x=>same(x,w._id))) fail('Room staff limit reached.');
          roster.addToSet(w._id);
          r.staffHistory.addToSet(w._id);
        } else {
          if(roster.some(x=>same(x,w._id))) r.staffHistory.addToSet(w._id);
          roster.pull(w._id);
        }
      }
      await r.save({
        session: s
      });
    } else fail('Unknown moderation action.');
    await audit(s, req.user._id, `moderation-${v.action}`, r._id);
  });
  json(res, {
    ok: true
  });
}
export async function roomTeam(req,res) {
  const r=await AuctionRoom.findById(id(req.params.id));
  await hostRoom(r,req.user,null);
  const roster=await AuctionWallet.find({_id:{$in:[...(r.operators||[]),...(r.moderators||[])]}}).select('handle').lean();
  const entries=ids=>ids.map(uid=>({_id:uid,handle:roster.find(w=>same(w._id,uid))?.handle||'Unknown user'}));
  json(res,{operators:entries(r.operators||[]),moderators:entries(r.moderators||[])});
}
export async function topup(req, res) {
  const v = req.body;
  if (v.terms !== true) fail('Accept the auction wallet terms before submitting a top-up.');
  const value = amount(v.amount, 100, 100000),
    proof = await submitProof(req, 'topup', value);
  json(res, {
    proof: proofMeta(proof)
  });
}
async function submitProof(req, purpose, requested) {
  const v = req.body,
    k = key(v.key),
    reference = requireReference(v.reference),
    referenceKey = refKey(reference);
  if (referenceKey.length < 3) fail('Enter the transfer reference.');
  let image;
  try {
    image = decodeProof(v.image);
  } catch (e) {
    fail(e.message);
  }
  const hash = crypto.createHash('sha256').update(image.data).digest('hex');
  try {
    return await tx(async s => {
      const prior = await AuctionProof.findOne({
        user: req.user._id,
        key: k
      }).session(s);
      if (prior) {
        if (prior.hash !== hash || prior.referenceKey !== referenceKey || prior.purpose !== purpose || purpose === 'purchase' && !same(prior.purchase, req.params.id) || purpose === 'topup' && prior.amountCents !== requested) fail('Upload reference already used.', 409);
        return prior;
      }
      const w = await AuctionWallet.findById(req.user._id).session(s);
      if (!w?.handle) fail('Choose your auction username first.');
      const c = purpose === 'topup' ? await requireOpen(s) : await config(s);
      if (!c.bank?.number || !c.bank?.holder) fail('Auction MoBanking is not configured. Contact support.', 409);
      let p = null,
        value = requested;
      if (purpose === 'purchase') {
        p = await ownPurchase(req, s);
        if(categoryOf(p)==='practice') fail('Practice purchases cannot accept real payment evidence.',409);
        value = due(p);
        if (p.payment !== 'Due' || !p.method || p.method !== 'NBD' || value == null || value <= 0) fail('This purchase is not accepting a MoBanking upload.', 409);
      } else if ((await AuctionProof.countDocuments({
        user: req.user._id,
        purpose: 'topup',
        status: 'Pending'
      }).session(s)) >= 5) fail('Please wait for your pending top-ups to be reviewed.');
      const rejected = await AuctionProof.findOne({
        user: req.user._id,
        referenceKey,
        status: 'Rejected',
        purpose,
        ...(p ? {
          purchase: p._id
        } : {})
      }).session(s);
      let r;
      if (rejected) {
        if (rejected.amountCents !== value) fail('The submitted amount differs from the previous evidence. Contact admin.');
        rejected.hash = hash;
        rejected.key = k;
        rejected.mime = image.mime;
        rejected.data = image.data;
        rejected.reference = reference;
        rejected.status = 'Pending';
        rejected.note = undefined;
        rejected.reviewedBy = undefined;
        rejected.reviewedAt = undefined;
        await rejected.save({
          session: s
        });
        await audit(s, req.user._id, 'proof-corrected', rejected._id);
        r = rejected;
      } else {
        [r] = await AuctionProof.create([{
          user: req.user._id,
          purpose,
          purchase: p?._id,
          amountCents: value,
          reference,
          referenceKey,
          hash,
          key: k,
          mime: image.mime,
          data: image.data,
          bankSnapshot: c.bank
        }], {
          session: s
        });
      }
      if (p) {
        p.proof = r._id;
        p.payment = 'Review';
        notice(p, 'MoBanking evidence uploaded', req.user._id);
        await p.save({
          session: s
        });
      }
      return r;
    });
  } catch (e) {
    if (e.code === 11000) fail('This payment screenshot or transfer reference was already submitted. Contact admin if you need to correct it.', 409);
    throw e;
  }
}
export async function purchaseProof(req, res) {
  const p = await submitProof(req, 'purchase');
  json(res, {
    proof: proofMeta(p)
  });
}
export async function proofImage(req, res) {
  const p = await AuctionProof.findById(id(req.params.id)).select('+data');
  if (!p || !same(p.user, req.user._id) && !fullAdmin(req.user)) fail('Payment evidence not found.', 404);
  res.set({
    'Content-Type': p.mime,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff'
  }).send(p.data);
}
export async function readPurchase(req, res) {
  const p = await ownPurchase(req);
  await AuctionPurchase.updateOne({
    _id: p._id,
    readAt: {
      $exists: false
    }
  }, {
    $set: {
      readAt: new Date()
    }
  });
  json(res, {
    ok: true
  });
}
export async function checkout(req, res) {
  const v = req.body;
  const out = await tx(async s => {
    const p = await ownPurchase(req, s);
    if(categoryOf(p)==='practice'){
      await requirePractice(req.user,s);
      if(v.action!=='simulateCheckout'||p.payment!=='Due'||p.stage!=='Won') fail('Invalid practice checkout.',409);
      p.fulfilment='collection';p.feeCents=0;p.driverCents=0;p.quoteAccepted=true;p.method='SIMULATED';p.stage='Checkout';
      notice(p,'Simulated checkout — no funds or delivery',req.user._id);await p.save({session:s});return p;
    }
    if (p.payment !== 'Due' || p.stage !== 'Won' && p.stage !== 'Checkout' || p.method) fail('Payment or fulfilment has already been arranged. Contact admin to change it.', 409);
    if (v.action === 'address') {
      if (!['collection', 'delivery'].includes(v.fulfilment)) fail('Choose collection or delivery.');
      p.fulfilment = v.fulfilment;
      p.quoteAccepted = false;
      p.feeCents = undefined;
      p.driverCents = undefined;
      p.quoteNote = '';
      if (v.fulfilment === 'collection') {
        p.address = undefined;
        p.feeCents = 0;
        p.driverCents = 0;
        p.quoteNote = 'Wait for collection confirmation from the seller.';
      } else {
        const a = v.address || {},
          name = text(a.name, 80),
          phone = text(a.phone, 40),
          details = text(a.details, 300),
          community = validCommunity(a.community);
        if (!name || !phone || !details) fail('Complete the recipient name, phone and address.');
        p.address = {
          name,
          phone,
          details,
          community
        };
        const h = await Settings.findById('hubs').session(s),
          rate = communityRate(h || {}, 'delivery', p.community, community);
        if (Number.isSafeInteger(rate?.feeCents) && Number.isSafeInteger(rate?.driverCents)) {
          p.feeCents = rate.feeCents;
          p.driverCents = rate.driverCents;
          p.quoteNote = 'Community route rate';
        } else p.quoteNote = 'Admin will provide a delivery quotation before payment.';
      }
    } else if (v.action === 'confirm') {
      if (!p.fulfilment || p.feeCents == null || !Number.isSafeInteger(v.feeCents) || v.feeCents !== p.feeCents || v.revision !== p.revision) fail('Review the current delivery quotation before choosing payment.', 409);
      if (!p.methods.includes(v.method)) fail('This payment arrangement is not available for this auction.');
      if (v.method === 'COD' && p.fulfilment !== 'delivery') fail('Cash on delivery requires delivery. Choose an alternate payment arrangement for collection.');
      p.quoteAccepted = true;
      p.method = v.method;
      p.stage = 'Checkout';
      if (due(p) === 0) await recordPaid(s, p, req.user._id, `DEPOSIT-${p._id}`);
    } else fail('Unknown checkout action.');
    notice(p, `Customer ${v.action}`, req.user._id);
    await p.save({
      session: s
    });
    return p;
  });
  json(res, {
    purchase: purchaseView(out)
  });
}
export async function recordPaid(s, p, actor, ref) {
  if(categoryOf(p)==='practice') fail('Practice purchases cannot be financially reconciled.',409);
  if (p.payment === 'Paid') fail('Payment already reconciled.', 409);
  if (!['Due', 'Review'].includes(p.payment) || due(p) == null || (categoryOf(p)==='secure'?p.depositState !== 'Reserved':p.budgetState!=='Committed')) fail('Missing confirmed checkout or valid deposit state.', 409);
  if (due(p) > 0) await reconcile(s, 'incoming', ref, due(p), p._id, actor);
  if(categoryOf(p)==='open') await finishBudgetPurchase(s,p,actor,'paid');
  else if (p.depositMode === 'apply') {
    await adjust(s, p.user, 0, -p.depositCents, 'deposit-applied', p._id, actor);
    p.depositState = 'Applied';
  } else {
    await adjust(s, p.user, p.depositCents, -p.depositCents, 'deposit-released', p._id, actor);
    p.depositState = 'Released';
  }
  p.payment = 'Paid';
  p.paymentReference = ref;
  p.paidAt = new Date();
  p.paidBy = actor;
  notice(p, 'Payment reconciled', actor);
}
export async function sellerAction(req, res) {
  const v = req.body;
  const p = await tx(async s => {
    const seller = await sellerApproved(req.user, s),
      p = await AuctionPurchase.findOne({
        _id: id(req.params.id),
        seller: seller._id
      }).session(s);
    if (!p) fail('Purchase not found.', 404);
    if (v.action === 'ready') {
      if (p.stage !== 'Checkout' || !(p.payment === 'Paid' || p.method === 'COD' && p.payment === 'Due')) fail('Order must be paid or confirmed for COD.');
      p.stage = 'Ready';
    } else if (v.action === 'requestPayout') {
      if(categoryOf(p)==='practice') fail('Practice purchases have no payout.',409);
      if (p.payment !== 'Paid' || p.stage !== 'Delivered' || p.settledAt) fail('Only paid, completed sales can be settled.');
      p.payoutRequestedAt = p.payoutRequestedAt || new Date();
    } else fail('Invalid seller action.');
    notice(p, `Seller ${v.action}`, req.user._id);
    await p.save({
      session: s
    });
    return p;
  });
  json(res, {
    purchase: sellerPurchase(p)
  });
}
export async function receipt(req, res) {
  const p = await ownPurchase(req),
    escape = v => String(v ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&apos;'
    })[c]),
    ref = `TT-AUC-${String(p._id).slice(-8).toUpperCase()}`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600"><rect width="900" height="600" rx="30" fill="#112920"/><rect x="35" y="35" width="830" height="530" rx="26" fill="none" stroke="#dcb864" stroke-width="2"/><g fill="#fff" font-family="Arial,sans-serif" text-anchor="middle"><text x="450" y="110" font-size="26" fill="#dcb864">TACTICAL TRENDS · AUCTION HUB</text><text x="450" y="186" font-size="48" font-weight="bold">CONGRATULATIONS!</text><text x="450" y="253" font-size="36">@${escape(p.handle)}</text><text x="450" y="307" font-size="24">${escape(p.item.slice(0, 52))}</text><text x="450" y="395" font-size="60" fill="#e8bf6d" font-weight="bold">EC$${(p.winningCents / 100).toFixed(2)}</text><text x="450" y="443" font-size="21">Winning bid · ${escape(ref)}</text><text x="450" y="483" font-size="18">${escape(p.wonAt.toISOString())}</text><text x="450" y="532" font-size="17" fill="#c6d4c9">${categoryOf(p)==='practice'?'PRACTICE ONLY · no real purchase':'Auction result confirmation · not a payment receipt'}</text></g></svg>`;
  res.set({
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': 'private, no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    'X-Content-Type-Options': 'nosniff'
  });
  if (req.query.download === '1') res.attachment(`${ref}.svg`);
  res.send(svg);
}
export async function emailWinner(p) {
  if(categoryOf(p)==='practice') return;
  try {
    const user = await User.findById(p.user).select('email');
    if (user?.email) await queueMail({
      email: user.email,
      subject: 'Congratulations — you won a Tactical Trends auction!',
      text: `You won ${p.item} for EC$${(p.winningCents / 100).toFixed(2)}. Sign in to Auction Hub → My auction wins to review the confirmation and payment options.`
    }, `auction-winner:${p._id}`);
    await AuctionPurchase.updateOne({
      _id: p._id
    }, {
      $set: {
        emailQueuedAt: new Date()
      }
    });
  } catch {
    console.error('Auction winner email could not be queued.');
  }
}
export async function adminData(req, res) {
  const [settings, sellers, rooms, purchases, proofs, auditRows, drivers, wallets, refunds] = await Promise.all([config(), AuctionSeller.find().select('+bank').sort({
    createdAt: -1
  }).limit(200).populate('user', 'name email'), prioritizedRooms({},100), AuctionPurchase.find().sort({
    createdAt: -1
  }).limit(200).populate('user', 'name email'), AuctionProof.find().sort({
    createdAt: -1
  }).limit(200).populate('user', 'name email'), AuctionAudit.find().sort({
    createdAt: -1
  }).limit(70).lean(), Driver.find({
    status: 'Approved',
    verified: true,
    services: 'delivery'
  }).select('name phone community').limit(200).lean(), AuctionWallet.aggregate([{
    $group: {
      _id: null,
      available: {
        $sum: '$available'
      },
      reserved: {
        $sum: '$reserved'
      }
    }
  }]), AuctionRefund.find().sort({
    createdAt: -1
  }).limit(120).lean()]);
  const revenuePipeline = [{$match:{category:{$ne:'practice'}}},{
    $group: {
      _id: null,
      paidSales: {
        $sum: {
          $cond: [{
            $eq: ['$payment', 'Paid']
          }, '$winningCents', 0]
        }
      },
      commission: {
        $sum: {
          $cond: [{
            $eq: ['$payment', 'Paid']
          }, '$commissionCents', 0]
        }
      },
      sellerOutstanding: {
        $sum: {
          $cond: [{
            $and: [{
              $eq: ['$payment', 'Paid']
            }, {
              $eq: ['$stage', 'Delivered']
            }, {
              $eq: [{
                $ifNull: ['$settledAt', null]
              }, null]
            }]
          }, '$sellerDueCents', 0]
        }
      },
      deliveryContribution: {
        $sum: {
          $cond: [{
            $and: [{
              $eq: ['$payment', 'Paid']
            }, {
              $eq: ['$stage', 'Delivered']
            }]
          }, {
            $subtract: [{
              $ifNull: ['$feeCents', 0]
            }, {
              $ifNull: ['$driverCents', 0]
            }]
          }, 0]
        }
      },
      unpaid: {
        $sum: {
          $cond: [{
            $in: ['$payment', ['Due', 'Review']]
          }, '$winningCents', 0]
        }
      }
    }
  }];
  const revenue=await AuctionPurchase.aggregate(revenuePipeline);
  const revenueByCategory={};
  for(const category of ['secure','open']) {
    revenueByCategory[category]=(await AuctionPurchase.aggregate([{$match:categoryFilter(category)},...revenuePipeline.slice(1)]))[0]||{};
  }
  const budgetAccounts=await AuctionBudget.find({category:'open'}).sort({updatedAt:-1}).limit(200).populate('user','name email').lean();
  const handles=await AuctionWallet.find({_id:{$in:budgetAccounts.map(b=>b.user?._id).filter(Boolean)}}).select('handle').lean();
  for(const b of budgetAccounts)b.handle=handles.find(w=>same(w._id,b.user?._id))?.handle;
  const practiceAccounts=await AuctionWallet.find({practiceAllowed:true}).select('handle').sort({updatedAt:-1}).limit(200).lean();
  json(res, {
    budgetAccounts,practiceAccounts,
    hosting:await hostingSummary(settings),
    revenueByCategory,
    settings,
    sellers: sellers.map(sellerView),
    rooms,
    purchases: purchases.map(p => purchaseView(p, true)),
    proofs: proofs.map(proofMeta),
    audit: auditRows,
    drivers,
    refunds,
    walletTotals: wallets[0] || {
      available: 0,
      reserved: 0
    },
    revenue: revenue[0] || {}
  });
}
export async function saveSettings(req, res) {
  const v = req.body;
  const bank = {
      name: text(v.bank?.name, 100),
      holder: text(v.bank?.holder, 100),
      number: text(v.bank?.number, 80),
      mobile: text(v.bank?.mobile, 40)
    },
    terms = text(v.terms, 4000), openTerms=text(v.openTerms,4000);
  if (typeof v.enabled !== 'boolean' || !['apply', 'release'].includes(v.depositMode) || !Array.isArray(v.methods) || !v.methods.length || v.methods.some(m => !['NBD', 'COD', 'EXTERNAL'].includes(m)) || new Set(v.methods).size !== v.methods.length) fail('Choose the auction operating and payment settings.');
  if (v.enabled && (!bank.name || !bank.holder || !bank.number || terms.length < 30 || v.confirmTerms !== true)) fail('Configure the auction bank account and agreed wallet/auction terms before enabling monetary participation.');
  if(v.openEnabled===true && (openTerms.length<30||v.confirmOpenTerms!==true)) fail('Review and approve the responsible bidding terms for Open Auctions.');
  if(v.openEnabled===true && v.methods.includes('NBD') && (!bank.name||!bank.holder||!bank.number)) fail('Configure the receiving account for MoBanking purchase payments.');
  const fields = {
    enabled: v.enabled,
    bank,
    terms,
    depositCents: amount(v.deposit, 100, 100000),
    commissionBps: Math.round(amount(v.commission, 0, 10000)),
    depositMode: v.depositMode,
    methods: v.methods,
    deadlineHours: integer(v.deadlineHours, 1, 168)
  };
  const out = await tx(async s => {
    await lockHosting(s);
    const c = await config(s);
    if (c.revision !== v.revision) fail('Settings changed. Refresh and try again.', 409);
    const extras={};
    for(const [field,category] of [['enabled','secure'],['openEnabled','open'],['practiceEnabled','practice']]){
      if(v[field]===undefined && field!=='enabled') continue;
      if(typeof v[field]!=='boolean') fail('Choose the auction category visibility.');
      if(!v[field] && c[field] && await AuctionRoom.exists({status:'Live',...categoryFilter(category)}).session(s)) fail('End or cancel live auctions in this category before disabling it.',409);
      extras[field]=v[field];
    }
    if(v.openTerms!==undefined){extras.openTerms=openTerms;if(openTerms!==c.openTerms)extras.openTermsRevision=(c.openTermsRevision||0)+1;}
    if(v.openCap!==undefined) extras.openCapCents=amount(v.openCap,100,100000000);
    if(v.openMaxOutstanding!==undefined) extras.openMaxOutstanding=integer(v.openMaxOutstanding,1,20);
    if(v.openDefaultThreshold!==undefined) extras.openDefaultThreshold=integer(v.openDefaultThreshold,1,10);
    Object.assign(c,extras);
    Object.assign(c, fields);
    if(c.openEnabled&&c.methods.includes('NBD')&&(!c.bank.name||!c.bank.holder||!c.bank.number)) fail('Open Auction MoBanking payments require a receiving account.');
    if(c.openEnabled&&(!c.openTerms||c.openTerms.length<30)) fail('Open Auction requires approved responsible bidding terms.');
    c.revision++;
    await c.save({
      session: s
    });
    await audit(s, req.user._id, 'settings-updated', 'auction', c.enabled ? 'Participation enabled' : 'Participation paused');
    return c;
  });
  json(res, {
    settings: out
  });
}
export async function saveHostingSettings(req,res) {
  const capacity=hostingInteger(req.body.platformLiveLimit,1,20);
  const settings=await tx(async s=>{
    await lockHosting(s);
    const c=await config(s);
    if(c.revision!==req.body.revision) fail('Settings changed. Refresh and try again.',409);
    if(await AuctionRoom.countDocuments({status:'Live'}).session(s)>capacity) fail('End live rooms before lowering the marketplace allowance.',409);
    c.platformLiveLimit=capacity;
    c.revision++;
    await c.save({session:s});
    await audit(s,req.user._id,'hosting-capacity-updated','auction',String(capacity));
    return c;
  });
  json(res,{settings});
}
export async function reviewSeller(req, res) {
  const v = req.body;
  if (!['Approved', 'Rejected', 'Suspended'].includes(v.status)) fail('Choose an approval decision.');
  const seller = await tx(async s => {
    await lockHosting(s);
    const seller = await AuctionSeller.findById(id(req.params.id)).session(s);
    if (!seller) fail('Seller not found.', 404);
    if (v.status !== 'Approved' && (await AuctionRoom.exists({
      seller: seller._id,
      status: 'Live'
    }).session(s))) fail('Cancel or end the seller’s live auction before suspending access.', 409);
    for(const [field,category] of [['secureAllowed','secure'],['openAllowed','open'],['practiceAllowed','practice']]){
      if(v[field]===undefined) continue;
      if(typeof v[field]!=='boolean') fail('Choose seller category permissions.');
      if(!v[field] && seller[field]!==false && await AuctionRoom.exists({seller:seller._id,status:'Live',...categoryFilter(category)}).session(s)) fail('End the seller’s live auction before removing its category permission.',409);
      seller[field]=v[field];
    }
    if(v.maxLiveAuctions!==undefined){
      seller.maxLiveAuctions=hostingInteger(v.maxLiveAuctions,1,10);
      if(await AuctionRoom.countDocuments({seller:seller._id,status:'Live'}).session(s)>effectiveSellerLimit(seller)) fail('End extra live rooms before reducing this seller’s allowance.',409);
    }
    seller.status = v.status;
    if (!["immediate", "fortnightly", "monthly"].includes(v.frequency || "immediate")) fail("Choose the seller settlement frequency.");
    seller.settlementFrequency = v.frequency || "immediate";
    seller.note = text(v.note, 500);
    seller.commissionBps = v.commission === '' || v.commission == null ? undefined : amount(v.commission, 0, 10000);
    seller.reviewedBy = req.user._id;
    await seller.save({
      session: s
    });
    await audit(s, req.user._id, `seller-${v.status}`, seller._id, `${seller.note} | Approved live rooms: ${seller.maxLiveAuctions??1}`);
    return seller;
  });
  json(res, {
    seller
  });
}
export async function reviewProof(req, res) {
  const v = req.body;
  if (!['Approved', 'Rejected'].includes(v.status)) fail('Choose approve or reject.');
  const note = text(v.note, 500);
  if (v.status === 'Rejected' && !note) fail('Enter a reason for rejection.');
  const p = await tx(async s => {
    const r = await AuctionProof.findById(id(req.params.id)).session(s);
    if (!r) fail('Evidence not found.', 404);
    if (r.status !== 'Pending') {
      if (r.status === v.status) return r;
      fail('This evidence has already been reviewed.', 409);
    }
    if (v.status === 'Approved' && (v.verified !== true || amount(v.actualAmount, 0, 2000000) !== r.amountCents)) fail('Verify the exact bank transfer amount before approving.');
    if (r.purpose === 'topup') {
      if (v.status === 'Approved') {
        await reconcile(s, 'incoming', r.reference, r.amountCents, r._id, req.user._id);
        await adjust(s, r.user, r.amountCents, 0, 'verified-topup', r._id, req.user._id);
      }
    } else {
      const p = await AuctionPurchase.findById(r.purchase).session(s);
      if (!p || !same(p.proof, r._id) || p.payment !== 'Review') fail('Purchase is no longer awaiting this payment review.', 409);
      if (v.status === 'Approved') {
        if (due(p) !== r.amountCents) fail('Amount changed; reconcile manually.', 409);
        await recordPaid(s, p, req.user._id, r.reference);
      } else {
        p.payment = 'Due';
        notice(p, `Evidence rejected: ${note}`, req.user._id);
      }
      await p.save({
        session: s
      });
    }
    r.status = v.status;
    r.note = note;
    r.reviewedBy = req.user._id;
    r.reviewedAt = new Date();
    await r.save({
      session: s
    });
    await audit(s, req.user._id, `proof-${v.status}`, r._id, note);
    return r;
  });
  json(res, {
    proof: proofMeta(p)
  });
}
export async function adminPurchase(req, res) {
  const v = req.body;
  const p = await tx(async s => {
    const p = await AuctionPurchase.findById(id(req.params.id)).session(s);
    if (!p) fail('Purchase not found.', 404);
    if (v.revision !== p.revision) fail('Purchase changed. Refresh before continuing.', 409);
    if(categoryOf(p)==='practice'){
      if(v.action==='practicePay'&&p.payment==='Due'&&p.stage==='Checkout'&&p.method==='SIMULATED'){
        await finishBudgetPurchase(s,p,req.user._id,'paid');p.payment='Paid';p.paidAt=new Date();
      }else if(v.action==='practiceComplete'&&p.payment==='Paid'&&['Checkout','Ready'].includes(p.stage)){
        p.stage='Delivered';
      }else if(v.action==='cancel'&&p.payment==='Due'&&['Won','Checkout','Ready'].includes(p.stage)){
        await finishBudgetPurchase(s,p,req.user._id,'cancel');p.payment='Cancelled';p.stage='Cancelled';
      }else fail('Practice purchases support simulation only. No real payment or settlement is allowed.',409);
      notice(p,'Practice '+v.action,req.user._id);await p.save({session:s});await audit(s,req.user._id,'practice-'+v.action,p._id);return p;
    }
    if (v.action === 'quote') {
      if (p.method || p.payment !== 'Due' || p.fulfilment !== 'delivery') fail('A delivery quote can only change before checkout confirmation.');
      p.feeCents = amount(v.fee, 0, 100000);
      p.driverCents = amount(v.driverPay, 0, p.feeCents);
      p.quoteNote = text(v.note, 300) || 'Admin confirmed';
      p.quoteAccepted = false;
    } else if (v.action === 'payment') {
      if (!p.method || due(p) == null || !['Due', 'Review'].includes(p.payment)) fail('No confirmed unpaid purchase.');
      if (p.method === 'NBD') fail('Review the uploaded MoBanking evidence instead.');
      if (v.verified !== true || amount(v.actualAmount, 0, 2000000) !== due(p)) fail('Confirm the exact amount received.');
      if (p.method === 'COD' && !['PickedUp', 'Delivered'].includes(p.stage)) fail('Record delivery collection after pickup.');
      const ref = requireReference(v.reference);
      await recordPaid(s, p, req.user._id, ref);
    } else if (v.action === 'ready') {
      if (p.stage !== 'Checkout' || !(p.payment === 'Paid' || p.method === 'COD' && p.payment === 'Due')) fail('Confirm payment or COD first.');
      p.stage = 'Ready';
    } else if (v.action === 'assign') {
      if (p.payment === 'RefundPending' || p.stage !== 'Ready' || p.fulfilment !== 'delivery') fail('The item must be ready for delivery.');
      const d = await Driver.findOne({
        _id: id(v.driver),
        verified: true,
        status: 'Approved',
        services: 'delivery'
      }).session(s);
      if (!d) fail('Choose an approved delivery driver.');
      p.driver = d._id;
      p.driverName = d.name;
      p.stage = 'Assigned';
    } else if (v.action === 'pickup') {
      if (p.stage !== 'Assigned') fail('Assign a driver before pickup.');
      p.stage = 'PickedUp';
    } else if (v.action === 'complete') {
      if (!(p.fulfilment === 'collection' && p.stage === 'Ready' || p.stage === 'PickedUp')) fail('Wait for pickup or collection.');
      if (p.payment !== 'Paid' && p.method !== 'COD') fail('Confirm payment first.');
      p.stage = 'Delivered';
    } else if (v.action === 'settle') {
      if (p.payment !== 'Paid' || p.stage !== 'Delivered' || p.settledAt) fail('Only paid and completed sales can be settled once.');
      p.settlementReference = requireReference(v.reference);
      if (v.verified !== true || amount(v.actualAmount, 0, 2000000) !== p.sellerDueCents) fail('Confirm the exact seller amount transferred.');
      await reconcile(s, 'outgoing', p.settlementReference, p.sellerDueCents, p._id, req.user._id);
      p.settledAt = new Date();
      p.settledBy = req.user._id;
    } else if (v.action === 'driverPay') {
      if (p.stage !== 'Delivered' || !p.driver || p.driverPaidAt || p.driverCents == null) fail('No outstanding driver payout.');
      if (v.verified !== true || amount(v.actualAmount, 0, 2000000) !== p.driverCents) fail('Confirm the exact driver payout.');
      p.driverReference = requireReference(v.reference);
      await reconcile(s, 'outgoing', p.driverReference, p.driverCents, p._id, req.user._id);
      p.driverPaidAt = new Date();
    } else if (v.action === 'reserveRefund') {
      if (p.payment !== 'Paid' || !['Checkout', 'Ready'].includes(p.stage) || p.settledAt || p.driver) fail('Only paid, unassigned purchases can be frozen for refund.');
      p.payment = 'RefundPending';
    } else if (v.action === 'completeRefund') {
      if (p.payment !== 'RefundPending' || p.settledAt) fail('Refund must be reserved before completion.');
      const value = due(p);
      if (v.verified !== true || amount(v.actualAmount, 0, 2000000) !== value) fail('Verify the exact external refund amount.');
      const ref = requireReference(v.reference);
      if (value > 0) await reconcile(s, 'outgoing', ref, value, p._id, req.user._id);
      if (p.depositState === 'Applied') {
        await adjust(s, p.user, p.depositCents, 0, 'purchase-refund-credit', p._id, req.user._id);
        p.depositState = 'Released';
      }
      p.refundReference = ref;
      p.refundedAt = new Date();
      p.payment = 'Refunded';
      p.stage = 'Cancelled';
    } else if (v.action === 'cancelRefund') {
      if (p.payment !== 'RefundPending' || v.verified !== true) fail('Confirm that the external refund was not sent.');
      p.payment = 'Paid';
    } else if (v.action === 'cancel') {
      if (p.payment !== 'Due' || !['Won', 'Checkout', 'Ready'].includes(p.stage) || (categoryOf(p)==='secure'?p.depositState !== 'Reserved':p.budgetState!=='Committed')) fail('Only unpaid, uncollected orders without an active payment review can be cancelled. Contact finance for other reversals.');
      if (!text(v.note, 300)) fail('Enter the cancellation reason.');
      if (p.method && v.verified !== true) fail('Confirm no external or cash payment has been received.', 409);
      if(categoryOf(p)==='open') {
        const c=await config(s);
        if(v.nonPayment===true && new Date(p.deadline)>new Date()) fail('Wait until the payment deadline before marking a non-payment incident.',409);
        await finishBudgetPurchase(s,p,req.user._id,'cancel',v.nonPayment===true,c.openDefaultThreshold);
      } else {
        await adjust(s,p.user,p.depositCents,-p.depositCents,'purchase-cancelled',p._id,req.user._id);
        p.depositState='Released';
      }
      p.payment = 'Cancelled';
      p.stage = 'Cancelled';
    } else fail('Unknown purchase operation.');
    notice(p, `${v.action}: ${text(v.note, 300)}`, req.user._id);
    await p.save({
      session: s
    });
    await audit(s, req.user._id, `purchase-${v.action}`, p._id, v.note || v.reference);
    return p;
  });
  json(res, {
    purchase: purchaseView(p, true)
  });
}
export async function refundWallet(req, res) {
  const v = req.body;
  const out = await tx(async s => {
    if (v.action === 'reserve') {
      const handle = text(v.handle, 24).toLowerCase(),
        value = amount(v.amount, 100, 100000),
        k = key(v.key);
      const w = await AuctionWallet.findOne({
        handleKey: handle
      }).session(s);
      if (!w) fail('Wallet not found.', 404);
      const existing = await AuctionRefund.findOne({
        user: w._id,
        key: k
      }).session(s);
      if (existing) {
        if (existing.amountCents !== value) fail('Refund reference already used.', 409);
        return existing;
      }
      const [r] = await AuctionRefund.create([{
        user: w._id,
        handle: w.handle,
        amountCents: value,
        key: k
      }], {
        session: s
      });
      await adjust(s, w._id, -value, value, 'refund-reserved', r._id, req.user._id);
      await audit(s, req.user._id, 'refund-reserved', r._id);
      return r;
    }
    const r = await AuctionRefund.findById(id(v.id)).session(s);
    if (!r) fail('Refund not found.', 404);
    if (r.status !== 'Reserved') fail('Refund has already been processed.', 409);
    if (v.verified !== true) fail('Confirm the external refund status.');
    if (v.action === 'complete') {
      const ref = requireReference(v.reference);
      await reconcile(s, 'outgoing', ref, r.amountCents, r._id, req.user._id);
      await adjust(s, r.user, 0, -r.amountCents, 'external-refund', r._id, req.user._id);
      r.status = 'Completed';
      r.reference = ref;
    } else if (v.action === 'cancel') {
      await adjust(s, r.user, r.amountCents, -r.amountCents, 'refund-cancelled', r._id, req.user._id);
      r.status = 'Cancelled';
    } else fail('Unknown refund action.');
    r.reviewedBy = req.user._id;
    await r.save({
      session: s
    });
    await audit(s, req.user._id, `refund-${r.status}`, r._id, r.reference);
    return r;
  });
  json(res, {
    refund: out
  });
}
export async function roomAccess(req,res) {
  const r=await AuctionRoom.findById(id(req.params.id));
  if(!r) fail('Auction not found.',404);
  const seller=await AuctionSeller.findById(r.seller);
  if(r.awaitingActivation) await hostRoom(r,req.user,null,'operator');
  if(categoryOf(r)==='practice') await requirePracticeRoomViewer(r,req.user,null,seller);
  const owner=fullAdmin(req.user)||seller?.status==='Approved'&&same(seller.user,req.user._id);
  const active=seller?.status==='Approved'&&sellerAllowed(seller,categoryOf(r))&&['Scheduled','Live'].includes(r.status);
  const operate=owner||active&&(r.operators||[]).some(x=>same(x,req.user._id));
  const staff=owner||[...(r.operators||[]),...r.moderators,...(r.staffHistory||[])].some(x=>same(x,req.user._id));
  json(res,{staff:!!staff,operate:!!operate,moderate:!!(operate||active&&r.moderators.some(x=>same(x,req.user._id)))});
}
export async function driverPurchases(req, res) {
  const d = await Driver.findOne({
    user: req.user._id,
    status: 'Approved',
    verified: true,
    services: 'delivery'
  });
  if (!d) return json(res, {
    purchases: []
  });
  const rows = await AuctionPurchase.find({
    driver: d._id,
    stage: {
      $in: ['Assigned', 'PickedUp', 'Delivered']
    }
  }).sort({
    createdAt: -1
  }).limit(100);
  json(res, {
    purchases: rows.map(p => ({
      _id: p._id,
      item: p.item,
      pickup: p.pickup,
      community: p.community,
      address: p.address,
      stage: p.stage,
      method: p.method,
      payment: p.payment,
      collectCents: p.method === 'COD' && p.payment !== 'Paid' ? due(p) : 0,
      driverCents: p.driverCents,
      driverPaidAt: p.driverPaidAt
    }))
  });
}
export async function driverProgress(req, res) {
  const action = req.body.action;
  const p = await tx(async s => {
    const d = await Driver.findOne({
      user: req.user._id,
      status: 'Approved',
      verified: true,
      services: 'delivery'
    }).session(s);
    if (!d) fail('Approved delivery driver required.', 403);
    const p = await AuctionPurchase.findOne({
      _id: id(req.params.id),
      driver: d._id
    }).session(s);
    if (!p) fail('Delivery not found.', 404);
    if (action === 'pickup' && p.stage === 'Assigned') p.stage = 'PickedUp';else if (action === 'complete' && p.stage === 'PickedUp' && (p.payment === 'Paid' || p.method === 'COD' && req.body.cashCollected === true)) p.stage = 'Delivered';else fail('Invalid delivery transition or missing COD confirmation.');
    notice(p, `Driver ${action}`, req.user._id);
    await p.save({
      session: s
    });
    return p;
  });
  json(res, {
    stage: p.stage
  });
}

export async function manageBidder(req,res){
  const v=req.body, handle=text(v.handle,24).toLowerCase();
  if(!handle||!['suspend','restore','allowPractice','revokePractice'].includes(v.action)||!text(v.note,300)) fail('Enter username, action and reason.');
  await tx(async s=>{
    const w=await AuctionWallet.findOne({handleKey:handle}).session(s);
    if(!w) fail('Auction username not found.',404);
    if(['allowPractice','revokePractice'].includes(v.action)){
      w.practiceAllowed=v.action==='allowPractice';await w.save({session:s});
    }else{
      let b=await AuctionBudget.findOne({user:w._id,category:'open'}).session(s);
      if(!b)b=new AuctionBudget({user:w._id,category:'open'});
      b.suspended=v.action==='suspend';b.restrictionNote=text(v.note,300);if(!b.suspended)b.defaults=0;
      b.revision++;await b.save({session:s});
    }
    await audit(s,req.user._id,'bidder-'+v.action,w._id,v.note);
  });
  json(res,{ok:true});
}
export async function remindOverdue(p){
  if(categoryOf(p)!=='open') return;
  try{
    const u=await User.findById(p.user).select('email');
    if(u?.email) await queueMail({email:u.email,subject:'Tactical Trends auction payment overdue',text:'Your winning auction purchase is overdue. Sign in to Auction Hub to arrange payment. Further open bids are restricted until resolved.'},'auction-overdue:'+p._id);
    await AuctionPurchase.updateOne({_id:p._id},{$set:{reminderQueuedAt:new Date()}});
  }catch{console.error('Auction payment reminder could not be queued.');}
}

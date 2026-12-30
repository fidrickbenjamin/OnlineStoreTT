import mongoose from 'mongoose';
import { AuctionSettings, AuctionWallet, AuctionLedger, AuctionSeller, AuctionRoom, AuctionBid, AuctionPurchase, AuctionAudit, models } from './models.js';
import { fail, text, cents, integer } from '../hubs/rules.js';
import { hubPresentation } from '../hubs/hubSettings.js';
import { Settings } from '../hubs/models.js';
import { categoryOf, categoryEnabled, sellerAllowed, requirePractice, checkBudget, adjustBudget, releaseLeader } from './budgets.js';
import { prepareHostingStorage } from './hosting.js';
import { fullAdmin } from '../hubs/permissions.js';
export const same = (a, b) => a != null && b != null && String(a) === String(b);
export const id = v => {
  if (!mongoose.isValidObjectId(v)) fail('Invalid auction reference.', 400);
  return v;
};
export const amount = (v, min = 0, max = 1000000) => {
  if (v === '' || v == null || !['number', 'string'].includes(typeof v) || !/^\d+(?:\.\d{1,2})?$/.test(String(v))) fail('Enter a valid XCD amount with at most two decimal places.');
  const n = cents(v);
  if (n < min || n > max) fail(`Amount must be between EC$${min / 100} and EC$${max / 100}.`);
  return n;
};
export const key = v => {
  if (typeof v !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(v)) fail('Invalid request key. Refresh and try again.');
  return v;
};
let ready;
export function assertTransactionTopology(hello) {
  if (!hello?.setName && hello?.msg !== "isdbgrid") fail("Auction transactions require a MongoDB replica set or sharded cluster. Use your existing Atlas cluster or configure a test replica set.", 503);
}
export async function ensureIndexes() {
  if (mongoose.connection.readyState !== 1 && !mongoose.connection.db) fail("Auction database is not ready. Try again shortly.", 503);
  if (!ready) ready = (async () => {
    assertTransactionTopology(await mongoose.connection.db.admin().command({
      hello: 1
    }));
    await Promise.all(models.map(async m => {
      await m.createCollection().catch(e => {
        if (e.code !== 48) throw e;
      });
      await m.createIndexes();
    }));
    await prepareHostingStorage();
  })().catch(e => {
    ready = null;
    throw e;
  });
  return ready;
}
export async function tx(fn) {
  await ensureIndexes();
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      result = await fn(session);
    }, {
      readConcern: {
        level: 'snapshot'
      },
      writeConcern: {
        w: 'majority'
      }
    });
    return result;
  } finally {
    await session.endSession();
  }
}
export async function config(session) {
  return (await AuctionSettings.findById('auction').session(session || null)) || new AuctionSettings({
    _id: 'auction'
  });
}
// Never parallelize operations inside a MongoDB transaction.
export async function auctionHubEnabled(session) {
  const h=await Settings.findById('hubs').session(session || null);
  return hubPresentation(h).find(x=>x.key==='auction')?.enabled!==false;
}
export async function requireOpen(session, category = 'secure') {
  const c=await config(session);
  if (!categoryEnabled(c,category) || !(await auctionHubEnabled(session))) fail('This auction category or the Auction Hub is paused. Ask admin to enable it in Auction Operations settings before going live or bidding.',409);
  return c;
}
export async function audit(session, actor, action, target, detail = '') {
  await AuctionAudit.create([{
    actor,
    action,
    target: String(target),
    detail: text(detail, 500)
  }], {
    session
  });
}
export async function adjust(session, user, availableDelta, reservedDelta, kind, reference, actor) {
  const filter = {
    _id: user
  };
  if (availableDelta < 0) filter.available = {
    $gte: -availableDelta
  };
  if (reservedDelta < 0) filter.reserved = {
    $gte: -reservedDelta
  };
  const wallet = await AuctionWallet.findOneAndUpdate(filter, {
    $inc: {
      available: availableDelta,
      reserved: reservedDelta
    }
  }, {
    new: true,
    session
  });
  if (!wallet) fail('Insufficient available auction coins or inconsistent reservation. Contact support if needed.', 409);
  await AuctionLedger.create([{
    user,
    kind,
    availableDelta,
    reservedDelta,
    reference: String(reference),
    actor,
    available: wallet.available,
    reserved: wallet.reserved
  }], {
    session
  });
  return wallet;
}
export function videoId(raw) {
  const v = text(raw, 300);
  if (!v) return '';
  if (/^[A-Za-z0-9_-]{11}$/.test(v)) return v;
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:' || u.username || u.password) throw Error();
    const h = u.hostname.toLowerCase(),
      p = u.pathname.split('/').filter(Boolean);
    let result = h === 'youtu.be' ? p[0] : ['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(h) ? u.searchParams.get('v') || (['live', 'embed'].includes(p[0]) ? p[1] : '') : '';
    if (/^[A-Za-z0-9_-]{11}$/.test(result)) return result;
  } catch {}
  fail('Enter a valid YouTube live video URL or video ID.');
}
export function lotFields(raw, c) {
  const v = raw || {},
    name = text(v.name, 100),
    description = text(v.description, 1200),
    condition = text(v.condition, 120);
  if (!name || !description || !condition) fail('Enter the item name, description and condition.');
  const image = text(v.image, 1200);
  if (image) {
    try {
      const u = new URL(image);
      if (u.protocol !== 'https:' || u.username || u.password) throw Error();
    } catch {
      fail('Item images must use an HTTPS URL.');
    }
  }
  const startCents = amount(v.start, 100),
    incrementCents = amount(v.increment, 1, 100000),
    reserveCents = v.reserve === '' || v.reserve == null ? startCents : amount(v.reserve, startCents);
  return {
    name,
    description,
    condition,
    image,
    startCents,
    incrementCents,
    reserveCents,
    depositCents: c.depositCents,
    duration: integer(v.duration ?? 30, 10, 300),
    antiSnipe: v.antiSnipe !== false,
    maxExtensions: integer(v.maxExtensions ?? 5, 0, 20)
  };
}
export const nextBid = l => l.leader ? l.currentCents + l.incrementCents : l.startCents;
export function bidDeadline(l, now) {
  return l.antiSnipe && l.extensions < l.maxExtensions && l.endAt.getTime() - now <= 5000 ? {
    endAt: new Date(now + 10000),
    extensions: l.extensions + 1
  } : {
    endAt: l.endAt,
    extensions: l.extensions
  };
}
export function due(p) {
  if (!p.quoteAccepted || p.feeCents == null) return null;
  return p.winningCents + p.feeCents - (categoryOf(p) === 'secure' && p.depositMode === 'apply' ? p.depositCents : 0);
}
export async function hostRoom(r, user, s, permission = 'owner') {
  if (!r) fail('Auction not found.', 404);
  if (fullAdmin(user)) return 'owner';
  const seller = await AuctionSeller.findById(r.seller).session(s || null);
  if (!seller || seller.status !== 'Approved') fail('The auction seller is not approved.',403);
  if (same(seller.user,user._id)) {
    if(categoryOf(r)==='practice'&&!sellerAllowed(seller,'practice')) fail('Admin has not approved practice hosting for this seller.',403);
    return 'owner';
  }
  if(categoryOf(r)==='practice') await requirePractice(user,s);
  const operator = (r.operators || []).some(x => same(x,user._id));
  const moderator = (r.moderators || []).some(x => same(x,user._id));
  if (sellerAllowed(seller,categoryOf(r)) && ['Scheduled','Live'].includes(r.status) &&
    ((permission === 'operator' && operator) || ((permission===true || permission==='moderation') && (operator || moderator)))) return operator?'operator':'moderator';
  fail('You do not have permission to control this auction.',403);
}
// Practice seller approval grants access to the seller's own room only.
// A separate practice wallet approval is still required for bidding or viewing other rooms.
export async function requirePracticeRoomViewer(r,user,session,knownSeller) {
  if(fullAdmin(user)) return;
  const seller=knownSeller===undefined?await AuctionSeller.findById(r.seller).session(session||null):knownSeller;
  if(seller?.status==='Approved'&&sellerAllowed(seller,'practice')&&same(seller.user,user?._id)) return;
  await requirePractice(user,session);
}
export async function closeLot(s, r, l, now, actor) {
  if (!['Active', 'Paused'].includes(l.state)) return null;
  let purchase = null;
  if (l.leader && l.currentCents >= l.reserveCents) {
    const category = categoryOf(r);
    if(category !== 'secure') await adjustBudget(s,l.leader,category,{reserved:-l.currentCents,committed:l.currentCents,activeCount:-1},'win-committed',l._id,actor);
    const commissionCents = category === 'practice' ? 0 : Math.round(l.currentCents * r.commissionBps / 10000);
    [purchase] = await AuctionPurchase.create([{
      room: r._id,
      lot: l._id,
      user: l.leader,
      seller: r.seller,
      sellerName: r.sellerName,
      handle: l.leaderHandle,
      item: l.name,
      description: l.description,
      image: l.image,
      winningCents: l.currentCents,
      category,
      budgetState: category === 'secure' ? undefined : 'Committed',
      depositCents: category === 'secure' ? l.depositCents : 0,
      depositMode: category === 'secure' ? r.depositMode : 'none',
      depositState: category === 'secure' ? 'Reserved' : 'Released',
      commissionCents,
      sellerDueCents: category === 'practice' ? 0 : l.currentCents - commissionCents,
      methods: r.methods,
      deadline: new Date(now + r.deadlineHours * 3600000),
      wonAt: new Date(now),
      community: r.community,
      pickup: r.pickup
    }], {
      session: s
    });
    l.state = 'Sold';
    l.result = purchase._id;
  } else {
    if (l.leader) { if(categoryOf(r)==='secure') await adjust(s,l.leader,l.depositCents,-l.depositCents,'release-unsold',l._id,actor); else await releaseLeader(s,r,l,'release-unsold',actor); }
    l.state = 'Unsold';
  }
  l.finishedAt = new Date(now);
  l.endAt = undefined;
  l.remainingMs = undefined;
  r.activeLot = undefined;
  r.activeDeadline = undefined;
  r.revision++;
  await r.save({
    session: s
  });
  return purchase;
}
export async function settleExpired(roomId, now = Date.now()) {
  const found = await AuctionRoom.exists({
    _id: roomId,
    status: 'Live',
    activeDeadline: {
      $lte: new Date(now)
    }
  });
  if (!found) return null;
  return tx(async s => {
    const r = await AuctionRoom.findById(roomId).session(s),
      l = r?.lots.id(r.activeLot);
    if (!r || !l || l.state !== 'Active' || !l.endAt || l.endAt.getTime() > now) return null;
    return closeLot(s, r, l, now, null);
  });
}
export async function bid(user, roomId, body) {
  id(roomId);
  id(body.lot);
  const requestKey = key(body.key);
  const bidCents = amount(body.amount, 100);
  return tx(async s => {
    const previous = await AuctionBid.findOne({
      user: user._id,
      key: requestKey
    }).session(s);
    if (previous) {
      if (!same(previous.room, roomId) || !same(previous.lot, body.lot) || previous.amountCents !== bidCents) fail('This bid reference belongs to a different bid.', 409);
      return {
        accepted: true,
        reused: true
      };
    }
    const r = await AuctionRoom.findById(roomId).session(s),
      l = r?.lots.id(body.lot),
      now = Date.now();
    if (!r || r.status !== 'Live' || !l || !same(r.activeLot, l._id) || l.state !== 'Active' || !l.endAt || l.endAt.getTime() <= now) fail('This auction item is not accepting bids.', 409);
    const category = categoryOf(r), c = await requireOpen(s,category);
    if(category==='practice') await requirePractice(user,s);
    if (r.muted.some(x => same(x, user._id))) fail('You have been restricted from participating in this room.', 403);
    const seller = await AuctionSeller.findById(r.seller).session(s);
    if (!seller || seller.status !== 'Approved' || !sellerAllowed(seller,category)) fail('This seller is not currently approved.', 409);
    if (same(seller.user, user._id) || r.moderators.some(x => same(x, user._id)) || (r.operators || []).some(x => same(x,user._id)) || (r.staffHistory || []).some(x => same(x,user._id))) fail('Hosts and room staff cannot bid in their own auction.', 403);
    const w = await AuctionWallet.findById(user._id).session(s);
    if (!w?.handle) fail('Choose an auction username before bidding.', 409);
    if (body.terms !== true) fail('Accept the auction terms before bidding.');
    if (bidCents !== nextBid(l)) fail('The next bid changed. Review the latest price and try again.', 409);
    if (category !== 'secure') {
      const ownLead = same(l.leader,user._id);
      const delta = ownLead ? bidCents-l.currentCents : bidCents;
      await checkBudget(s,user._id,category,c,delta,ownLead);
      if(l.leader && !ownLead) await releaseLeader(s,r,l,'outbid',user._id);
      await adjustBudget(s,user._id,category,{available:-delta,reserved:delta,...(!ownLead?{activeCount:1}:{})},'bid-hold',l._id,user._id);
    } else if (!same(l.leader, user._id)) {
      if (l.leader) await adjust(s, l.leader, l.depositCents, -l.depositCents, 'outbid', l._id, user._id);
      await adjust(s, user._id, -l.depositCents, l.depositCents, 'bid-hold', l._id, user._id);
    }
    l.currentCents = bidCents;
    l.leader = user._id;
    l.leaderHandle = w.handle;
    Object.assign(l, bidDeadline(l, now));
    r.activeDeadline = l.endAt;
    r.revision++;
    await r.save({
      session: s
    });
    await AuctionBid.create([{
      room: r._id,
      lot: l._id,
      user: user._id,
      handle: w.handle,
      amountCents: bidCents,
      category,
      termsAcceptedAt: new Date(now),
      key: requestKey
    }], {
      session: s
    });
    return {
      accepted: true,
      amountCents: bidCents
    };
  });
}

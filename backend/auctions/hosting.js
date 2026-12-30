import { AuctionHostingGate, AuctionRoom } from './models.js';
import { fail } from '../hubs/rules.js';

export const approvedLimit = seller => seller?.maxLiveAuctions ?? 1;
export const effectiveSellerLimit = seller => seller?.hostingPreference === 'single' ? 1 : approvedLimit(seller);
export const platformLimit = settings => settings?.platformLiveLimit ?? 3;
export function hostingInteger(value, min, max) {
  if (!['number','string'].includes(typeof value) || !/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value)<min || Number(value)>max) fail(`Enter a whole number between ${min} and ${max}.`);
  return Number(value);
}
export function isLegacyLiveIndex(index) {
  return index.unique === true && Object.keys(index.key || {}).length === 1 && index.key.seller === 1 &&
    Object.keys(index.partialFilterExpression || {}).length === 1 && (index.partialFilterExpression.status === 'Live' || (index.partialFilterExpression.status?.$eq === 'Live' && Object.keys(index.partialFilterExpression.status).length===1));
}
// Never drop unrelated indexes. This is safe to repeat on restart or concurrently on another instance.
export async function prepareHostingStorage() {
  try {
    await AuctionHostingGate.updateOne({_id:'live-rooms'}, {$setOnInsert:{epoch:0}}, {upsert:true});
  } catch (e) { if (e.code !== 11000) throw e; }
  for (const index of await AuctionRoom.collection.indexes()) {
    if (isLegacyLiveIndex(index)) {
      try { await AuctionRoom.collection.dropIndex(index.name); }
      catch (e) { if (e.code !== 27) throw e; }
    }
  }
}
export async function lockHosting(session) {
  const result = await AuctionHostingGate.updateOne({_id:'live-rooms'}, {$inc:{epoch:1}}, {session});
  if (result.matchedCount !== 1) fail('Auction hosting is temporarily unavailable; please retry.',503);
}
export async function assertVideoAvailable(session, room, video) {
  if (video && await AuctionRoom.exists({status:'Live',videoId:video,_id:{$ne:room._id}}).session(session)) fail('This video is already assigned to another live auction. Use a separate live video.',409);
}
export async function assertCanStart(session, room, seller, settings) {
  const own = await AuctionRoom.countDocuments({seller:room.seller,status:'Live'}).session(session);
  if (own >= effectiveSellerLimit(seller)) fail('Your live auction allowance is full. End a room or ask admin to approve more slots.',409);
  const total = await AuctionRoom.countDocuments({status:'Live'}).session(session);
  if (total >= platformLimit(settings)) fail('Marketplace live room capacity is full. Wait for a slot to become available.',409);
  await assertVideoAvailable(session,room,room.videoId);
}
export async function prioritizedRooms(filter={},limit=60,statuses=['Scheduled','Ended','Cancelled']) {
  const live = await AuctionRoom.find({...filter,status:'Live'}).sort({scheduledAt:1,_id:1}).limit(limit);
  if (live.length>=limit) return live;
  const rest = await AuctionRoom.find({...filter,status:{$in:statuses}}).sort({scheduledAt:-1,_id:-1}).limit(limit-live.length);
  return [...live,...rest];
}
export async function hostingSummary(settings,seller) {
  const grouped=await AuctionRoom.aggregate([{$match:{status:'Live'}},{$group:{_id:'$seller',count:{$sum:1}}}]);
  const platformLive=grouped.reduce((sum,r)=>sum+r.count,0);
  const sellerLive=grouped.find(r=>String(r._id)===String(seller?._id))?.count||0;
  return {platformLive,platformLimit:platformLimit(settings),...(seller?{sellerLive,approvedLimit:approvedLimit(seller),sellerLimit:effectiveSellerLimit(seller),preference:seller.hostingPreference||'approved'}:{sellerLiveCounts:Object.fromEntries(grouped.map(r=>[String(r._id),r.count]))})};
}
// Planned windows are advisory; actual starts are governed by transactional capacity.
export function peakOverlappingRooms(rooms,start,end) {
  const events=[[start,1],[end,-1]];
  for (const room of rooms) {
    const a=new Date(room.scheduledAt).getTime(), b=a+(room.plannedDurationMinutes??60)*60000;
    if (a<end && b>start) events.push([Math.max(a,start),1],[Math.min(b,end),-1]);
  }
  let n=0,peak=0;
  for(const [,delta] of events.sort((a,b)=>a[0]-b[0]||a[1]-b[1])) {n+=delta;peak=Math.max(peak,n);}
  return peak;
}
export async function scheduleWarning(session,seller,scheduledAt,minutes) {
  const start=scheduledAt.getTime(),end=start+minutes*60000;
  const rooms=await AuctionRoom.find({seller:seller._id,status:{$in:['Scheduled','Live']},scheduledAt:{$lt:new Date(end)},$expr:{$gt:[{$add:['$scheduledAt',{$multiply:[{$ifNull:['$plannedDurationMinutes',60]},60000]}]},scheduledAt]}}).select('scheduledAt plannedDurationMinutes').session(session);
  if(peakOverlappingRooms(rooms,start,end)>effectiveSellerLimit(seller)) return 'This schedule overlaps more rooms than your approved live allowance. You can save it, but may need to reschedule or end a room before going live.';
  return '';
}

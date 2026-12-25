import mongoose from 'mongoose';
import {Business,Job,Menu,RestaurantAccount} from './models.js';
import {partnerContext,teamView,maskBank,openBank,activePayout,sid} from './partnerAccess.js';
import {publicDraft} from './partnerMenu.js';
import {financeState} from './partnerFinance.js';
import {performBusinessAction,completeRestaurantCollection} from './controllers.js';
import {can,fullAdmin} from './permissions.js';
import {fail,integer} from './rules.js';
import {businessAvailability} from './hours.js';
import {dayRange} from './operations.js';

export function partnerOrder(j){
 return {_id:sid(j),kind:j.kind,status:j.status,payment:j.payment,paymentMethod:j.paymentMethod,businessAccepted:j.businessAccepted,foodReady:j.foodReady,fulfilment:j.fulfilment,foodOps:j.foodOps,createdAt:j.createdAt,scheduledAt:j.scheduledAt,revision:j.revision,items:(j.items||[]).map(i=>({name:i.name,quantity:i.quantity,options:i.options||[]})),details:j.details,driverName:j.driverName,timeline:(j.timeline||[]).map(t=>({message:/payment verified|cash reconciled|refund recorded/i.test(t.message)?'Tactical Trends updated payment records.':t.message,at:t.at,actorRole:t.actorRole}))};
}
export async function dashboard(req,res){
 const ctx=await partnerContext(req),b=ctx.business,active={business:b._id,kind:'food',status:{$nin:['Completed','Cancelled']}},range=dayRange(req.query.date);
 const [all,requested,preparing,ready,completed,history]=await Promise.all([Job.countDocuments(active),Job.countDocuments({...active,status:'Requested',businessAccepted:{$ne:true}}),Job.countDocuments({...active,'foodOps.preparingAt':{$ne:null},foodReady:{$ne:true}}),Job.countDocuments({...active,foodReady:true,status:{$in:['Confirmed','Assigned']}}),Job.countDocuments({business:b._id,kind:'food',status:'Completed','foodOps.completedAt':{$gte:range.from,$lt:range.to}}),Job.find({...active}).select('kind status payment paymentMethod businessAccepted foodReady fulfilment foodOps createdAt scheduledAt revision items details driverName timeline').sort({createdAt:1,_id:1}).limit(100).lean()]);
 const gross=ctx.role==='owner'?await Job.aggregate([{$match:{business:b._id,kind:'food',payment:'Paid',status:{$ne:'Cancelled'},paidAt:{$gte:range.from,$lt:range.to}}},{$group:{_id:null,cents:{$sum:'itemsCents'},count:{$sum:1}}}]):[];
 res.set('Cache-Control','private, no-store').json({business:{id:sid(b),name:b.name,status:b.status,archived:Boolean(b.archived),acceptingOrders:b.acceptingOrders,hours:b.hours,schedule:b.schedule,description:b.description,phone:b.phone,image:b.image,cardBanner:b.cardBanner,bannerPosition:b.bannerPosition,revision:b.revision,...businessAvailability(b)},role:ctx.role,revision:ctx.revision,metrics:{active:all,requested,preparing,ready,completed,...(ctx.role==='owner'?{grossCents:gross[0]?.cents||0,paidOrders:gross[0]?.count||0}:{})},date:range.date,jobs:history.map(partnerOrder),...(ctx.role==='owner'?{members:await teamView(ctx)}:{})});
}
export async function history(req,res){
 const ctx=await partnerContext(req),range=dayRange(req.query.date),page=integer(req.query.page||1,1,1000000),filter={business:ctx.business._id,kind:'food',createdAt:{$gte:range.from,$lt:range.to}};
 const [total,rows]=await Promise.all([Job.countDocuments(filter),Job.find(filter).sort({createdAt:-1,_id:-1}).skip((page-1)*30).limit(30).select('kind status payment paymentMethod businessAccepted foodReady fulfilment foodOps createdAt scheduledAt revision items details driverName timeline').lean()]);
 res.set('Cache-Control','private, no-store').json({jobs:rows.map(partnerOrder),page,pages:Math.max(1,Math.ceil(total/30)),total,date:range.date});
}
export async function orderAction(req,res){
 const ctx=await partnerContext(req,['owner','manager','kitchen'],{active:true});
 if(!mongoose.isValidObjectId(req.params.order))fail('Order not found.',404);
 const order=await Job.findOne({_id:req.params.order,business:ctx.business._id,kind:'food'}).select('+completionCode');
 if(!order)fail('Order not found.',404);
 req.partnerRole=ctx.role;
 const next=req.body.action==='collect'?await completeRestaurantCollection(req,order):await performBusinessAction(req,order,ctx.business);
 res.json({job:partnerOrder(next.toObject())});
}
export async function adminList(req,res){
 const [businesses,accounts,drafts]=await Promise.all([Business.find({type:{$in:['Restaurant','Bar','Restaurant & Bar']}}).select('name status archived owner').sort({name:1}).lean(),RestaurantAccount.find().select('_id partner.members.user partner.bank.verifiedAt payouts.status').lean(),Menu.aggregate([{$match:{'partnerDraft.status':'Pending'}},{$group:{_id:'$business',count:{$sum:1}}}])]);
 const mapped=new Map(accounts.map(a=>[sid(a),a])),counts=new Map(drafts.map(d=>[sid(d),d.count]));
 res.set('Cache-Control','private, no-store').json({restaurants:businesses.map(b=>{const a=mapped.get(sid(b));return {id:sid(b),name:b.name,status:b.status,archived:Boolean(b.archived),...(fullAdmin(req.user)?{staffCount:(a?.partner?.members?.length||0)+(b.owner?1:0)}:{}),...(can(req.user,'catalogue')?{proposals:counts.get(sid(b))||0}:{}),...(can(req.user,'finance')?{bankVerified:Boolean(a?.partner?.bank?.verifiedAt),payoutStatus:activePayout(a)?.status||null}: {})};})});
}
export async function adminDetail(req,res){
 const ctx=await partnerContext(req,[],{admin:true}),b=ctx.business,account=ctx.account;
 const output={business:{id:sid(b),name:b.name,status:b.status,archived:Boolean(b.archived)},revision:ctx.revision};
 if(fullAdmin(req.user))output.members=await teamView(ctx);
 if(can(req.user,'catalogue'))output.proposals=(await Menu.find({business:b._id,'partnerDraft.status':'Pending'}).select('+partnerDraft').lean()).map(publicDraft);
 if(can(req.user,'finance')){
  const bank=account?.partner?.bank;
  output.bank=openBank(bank);
  output.payouts=(account?.payouts||[]).map(p=>({_id:sid(p),amountCents:p.amountCents,status:p.status,requestedAt:p.requestedAt,paidAt:p.paidAt,reference:p.reference,note:p.note,allocations:p.allocations,bank:['Requested','Processing'].includes(p.status)?openBank(p.bank):maskBank(p.bank)})).reverse();
  const f=await financeState(ctx);output.finance={balanceCents:f.state.summary.currentBalanceCents,eligibleCents:f.eligibleCents,reservedCents:f.reservedCents};
 }
 res.set('Cache-Control','private, no-store').json(output);
}

import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {Job,RestaurantAccount} from './models.js';
import {FinanceRecord,SettlementReference} from '../commercial/models.js';
import {ledgerState} from '../commercial/settlementController.js';
import {accountState} from './restaurantAccounts.js';
import {partnerContext,activePayout,updatePartnerAccount,noActivePayout,maskBank,openBank,sid} from './partnerAccess.js';
import {can} from './permissions.js';
import {cents,fail,text} from './rules.js';
import User from '../models/user.js';
import {queueMail} from '../services/mailOutbox.js';

export function eligibility(row,job,provider,now=new Date()){
 if(row.kind!=='food'||!job||!Number.isSafeInteger(row.outstandingCents)||row.outstandingCents<=0||row.reviewRequired||row.costUnknown||job.commercialVersion!==1)return 'Supplier cost or account review required';
 if(job.status!=='Completed')return 'Awaiting fulfilment';
 if(job.payment!=='Paid'||!job.paidAt)return 'Awaiting verified customer payment';
 if(row.dueAt&&+new Date(row.dueAt)>+now)return 'Agreed settlement date not reached';
 if(job.paymentMethod==='NBD')return job.receipt?.reviewStatus==='Approved'?null:'Awaiting bank verification';
 if(job.paymentMethod==='CASH')return job.paidCashHolder==='admin'&&!job.cashWithDriver||job.cashReconciled===true?null:'Awaiting cash reconciliation';
 if(['PayPal','ShopdmPay'].includes(job.paymentMethod))return provider?.settlement&&Number.isSafeInteger(provider.netCashCents)&&provider.netCashCents>=row.outstandingCents?null:'Awaiting provider settlement';
 return 'Payment method needs review';
}
export function allocatePayout(rows,amount,balance){
 if(!Number.isSafeInteger(amount)||amount<=0||amount>Math.max(0,balance))fail('Choose an amount within the available restaurant balance.',409);
 let remaining=amount;const allocations=[];
 for(const row of rows){if(row.hold||row.outstandingCents<=0)continue;const part=Math.min(row.outstandingCents,remaining);if(part>0)allocations.push({job:row.id,amountCents:part});remaining-=part;if(!remaining)break;}
 if(remaining||allocations.length>300)fail('Choose a smaller amount within eligible orders (maximum 300 orders per request).',409);
 return allocations;
}
function safePayout(p,{admin=false}={}){return {_id:sid(p),amountCents:p.amountCents,status:p.status,requestedAt:p.requestedAt,reviewedAt:p.reviewedAt,paidAt:p.paidAt,reference:p.reference,note:p.note,allocations:p.allocations,bank:admin&&['Requested','Processing'].includes(p.status)?openBank(p.bank):maskBank(p.bank)};}
export async function financeState(ctx,date){
 const state=await accountState(ctx.business._id,date);
 if(state.revision!==ctx.revision)fail('Restaurant account changed. Refresh and retry.',409);
 const ids=state.orders.filter(r=>r.kind==='food'&&r.outstandingCents>0).map(r=>r.id);
 const [jobs,records]=await Promise.all([Job.find({_id:{$in:ids},business:ctx.business._id,kind:'food'}).select('status payment paidAt paymentMethod paidCashHolder cashWithDriver cashReconciled receipt.reviewStatus commercialVersion').lean(),FinanceRecord.find({_id:{$in:ids.map(id=>'hub:'+id)}}).lean()]);
 const byId=new Map(jobs.map(j=>[sid(j),j])),byRecord=new Map(records.map(r=>[r._id,ledgerState(r)])),rows=state.orders.filter(r=>r.kind==='food').map(r=>({...r,hold:r.outstandingCents>0?eligibility(r,byId.get(r.id),byRecord.get('hub:'+r.id)):null})),pending=activePayout(ctx.account);
 const eligible=Math.min(Math.max(0,state.summary.currentBalanceCents),rows.reduce((sum,r)=>sum+(!r.hold?Math.max(0,r.outstandingCents):0),0));
 return {state,rows,eligibleCents:eligible,availableCents:pending?0:eligible,reservedCents:pending?.amountCents||0};
}
export async function partnerFinance(req,res){
 const ctx=await partnerContext(req,['owner']),f=await financeState(ctx,req.query.date),s=f.state;
 res.set('Cache-Control','private, no-store').json({revision:ctx.revision,date:s.date,frequency:s.terms?.frequency||'immediate',bank:maskBank(ctx.account?.partner?.bank),summary:{...s.summary,eligibleCents:f.eligibleCents,availableCents:f.availableCents,reservedCents:f.reservedCents},orders:f.rows.map(r=>({id:r.id,createdAt:r.createdAt,status:r.status,payment:r.payment,paymentMethod:r.paymentMethod,foodCents:r.foodCents,chargeCents:r.chargeCents,adjustmentCents:r.adjustmentCents,paidCents:r.paidCents,outstandingCents:r.outstandingCents,dueAt:r.dueAt,hold:r.hold,costUnknown:r.costUnknown})),entries:s.entries.map(e=>({id:e.id,type:e.type,amountCents:e.deltaCents,reference:e.reference,at:e.at,reversed:e.reversed,paymentMethod:e.paymentMethod})),payouts:(ctx.account?.payouts||[]).map(p=>safePayout(p)).reverse()});
}
async function notifyFinance(ctx,p,action){
 try{const admins=await User.find({role:'admin'}).select('name email role adminAccess').lean(),owners=[ctx.business.owner,...(ctx.account?.partner?.members||[]).filter(m=>m.role==='owner').map(m=>m.user)].filter(Boolean),users=await User.find({_id:{$in:owners}}).select('email').lean(),recipients=new Set([...admins.filter(a=>can(a,'finance')),...users].map(u=>u.email).filter(Boolean));await Promise.allSettled([...recipients].map(email=>queueMail({email,subject:'Restaurant settlement update',text:`A restaurant settlement request for XCD ${(p.amountCents/100).toFixed(2)} is ${action}. Sign in to the restaurant portal or Hub Operations to review the details. No bank information is included in email.`},`restaurant-payout:${p._id}:${action}:${email}`)));}catch{console.error('Restaurant settlement notification could not be queued.');}
}
export async function requestPayout(req,res){
 const ctx=await partnerContext(req,['owner'],{active:true}),v=req.body,key=text(v.requestKey,80),amount=cents(v.amount);
 if(!/^[a-zA-Z0-9-]{12,80}$/.test(key)||amount<1)fail('Enter a positive settlement amount and refresh the request key if necessary.');
 const existing=ctx.account?.payouts?.find(p=>p.requestKey===key);
 if(existing){if(existing.amountCents!==amount)fail('Request key already used for another amount.',409);return res.json({payout:safePayout(existing),reused:true});}
 if(activePayout(ctx.account))fail('A payout is already pending. Wait for it to be resolved.',409);
 const bank=ctx.account?.partner?.bank;if(!bank?.verifiedAt||!bank?.accountCipher)fail('Add your NBD account and have Tactical Trends verify it first.',409);
 openBank(bank);const f=await financeState(ctx),allocations=allocatePayout(f.rows,amount,f.availableCents),p={_id:new mongoose.Types.ObjectId(),requestKey:key,amountCents:amount,allocations,bank,status:'Requested',requestedBy:req.user._id,requestedAt:new Date()};
 await updatePartnerAccount(ctx,v.revision,{$push:{payouts:p}},noActivePayout);
 await notifyFinance(ctx,p,'Requested');res.status(201).json({payout:safePayout(p)});
}
export async function cancelPayout(req,res){
 const ctx=await partnerContext(req,['owner']),p=activePayout(ctx.account);
 if(!p||sid(p)!==req.params.payout||p.status!=='Requested')fail('Only an unprocessed request can be cancelled.',409);
 await updatePartnerAccount(ctx,req.body.revision,{$set:{'payouts.$.status':'Cancelled','payouts.$.reviewedAt':new Date(),'payouts.$.reviewedBy':req.user._id}},{payouts:{$elemMatch:{_id:p._id,status:'Requested'}}});
 await notifyFinance(ctx,p,'Cancelled');res.json({success:true});
}
export async function reviewPayout(req,res){
 if(!can(req.user,'finance'))fail('Finance permission required.',403);
 const ctx=await partnerContext(req,[],{admin:true}),v=req.body,p=ctx.account?.payouts?.find(p=>sid(p)===req.params.payout);
 if(!p)fail('Settlement request not found.',404);
 const note=text(v.note,400),reference=text(v.reference,160);
 if(p.status==='Paid'&&v.action==='paid'&&p.reference===reference)return res.json({success:true,reused:true});
 if(!['Requested','Processing'].includes(p.status))fail('This settlement request is no longer active.',409);if(Number(v.revision)!==ctx.revision)fail('Restaurant account changed. Refresh and retry.',409);
 let set={'payouts.$.reviewedAt':new Date(),'payouts.$.reviewedBy':req.user._id},push;
 if(v.action==='start'){
  if(p.status!=='Requested'||v.confirm!==true)fail('Confirm the verified destination and eligibility before beginning the transfer.',409);
  if(ctx.business.archived||ctx.business.status!=='Approved')fail('Restaurant is not active. Review the settlement manually.',409);
  const f=await financeState(ctx),rows=new Map(f.rows.map(r=>[r.id,r]));
  if(p.amountCents>f.eligibleCents||p.allocations.some(a=>!rows.has(a.job)||rows.get(a.job).hold||rows.get(a.job).outstandingCents<a.amountCents))fail('Eligible funds changed. Reject this request and ask for a new amount.',409);
  if(!ctx.account.partner?.bank?.verifiedAt||ctx.account.partner.bank.accountCipher!==p.bank?.accountCipher||ctx.account.partner.bank.holder!==p.bank?.holder)fail('Bank details changed. Reject and verify again.',409);
  set['payouts.$.status']='Processing';
 }else if(v.action==='reject'){
  if(!note||p.status==='Processing'&&v.confirm!==true)fail('Record the reason and confirm that no transfer was made.');
  set={...set,'payouts.$.status':'Rejected','payouts.$.note':note};
 }else if(v.action==='paid'){
  if(p.status!=='Processing'||!reference||v.confirm!==true)fail('Begin processing first, then record the actual successful NBD transfer reference.',409);
  if(ctx.account.entries?.some(e=>e.type==='payment'&&String(e.reference).toLowerCase()===reference.toLowerCase()))fail('This transfer reference is already recorded for this restaurant.',409);
  const referenceKey=crypto.createHash('sha256').update('restaurant-nbd:'+reference.toLowerCase()).digest('hex'),orderKey='restaurant:'+sid(ctx.business)+':'+sid(p);
  let binding;
  try{binding=await SettlementReference.findOneAndUpdate({_id:referenceKey},{$setOnInsert:{orderKey,reference}},{new:true,upsert:true});}
  catch(e){if(e.code!==11000)throw e;binding=await SettlementReference.findById(referenceKey);}
  if(binding?.orderKey!==orderKey)fail('This NBD transfer reference is already linked to another restaurant payout.',409);
  // Processing locks all other supplier ledger mutations. Record the actual transfer
  // and release the reservation together; an external refund never erases a transfer.
  const now=new Date();
  set={...set,'payouts.$.status':'Paid','payouts.$.paidAt':now,'payouts.$.reference':reference,'payouts.$.note':note};
  push={entries:{_id:new mongoose.Types.ObjectId(),requestKey:'restaurant-payout-'+sid(p),type:'payment',deltaCents:-p.amountCents,allocations:p.allocations,reference,recipient:p.bank.holder,note,payoutId:sid(p),paymentMethod:'NBD',by:req.user._id,at:now,recordedAt:now}};
 }else fail('Choose a settlement action.');
 await updatePartnerAccount(ctx,v.revision,{$set:set,...(push?{$push:push}:{})},{payouts:{$elemMatch:{_id:p._id,status:p.status}}});
 await notifyFinance(ctx,p,set['payouts.$.status']);res.json({success:true});
}
const csv=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';
export async function statement(req,res){
 const ctx=await partnerContext(req,['owner']),f=await financeState(ctx,req.query.date),s=f.state,rows=[['Restaurant',ctx.business.name],['Dominica date',s.date],['Opening XCD',s.summary.openingCents/100],['Accrued food purchases XCD',s.summary.foodCents/100],['Supplier payments XCD',s.summary.paymentsCents/100],['Closing XCD',s.summary.closingCents/100],[],['Order','Stage','Customer payment','Food sales XCD','Restaurant entitlement XCD','Paid XCD','Outstanding XCD','Hold']];
 for(const r of f.rows)rows.push([r.id,r.status,r.payment,r.foodCents/100,(r.chargeCents+r.adjustmentCents)/100,r.paidCents/100,r.outstandingCents/100,r.hold||'']);
 res.set({'Cache-Control':'private, no-store','Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="restaurant-statement-${s.date}.csv"`}).send('\ufeff'+rows.map(r=>r.map(csv).join(',')).join('\r\n'));
}

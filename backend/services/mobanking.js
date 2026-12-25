import mongoose from 'mongoose';
import crypto from 'node:crypto';
import Order from '../models/order.js';
import {Job} from '../hubs/models.js';
import {can} from '../hubs/permissions.js';
import {assertGateway} from './paymentGateways.js';
import {withOrderLock,ensureReserved} from './orderInventory.js';
import {decodeProof} from '../utils/orderRules.js';
import {notifyOrder} from './orderNotifications.js';
import {notifyHub} from './hubNotifications.js';
import ErrorHandler from '../utils/errorHandler.js';

// Existing checkout details, now served consistently by the backend. No bank API or credentials.
export const BANK_DETAILS=Object.freeze({bank:'National Bank of Dominica',accountName:'Fidrick Benjamin',accountNumber:'600400420',mobileId:'7672858487'});
const sessionSchema=new mongoose.Schema({scope:{type:String,enum:['retail','hub']},target:mongoose.Schema.Types.ObjectId,owner:mongoose.Schema.Types.ObjectId,totalCents:Number,paymentReference:String,bank:mongoose.Schema.Types.Mixed,claimedAt:Date,draftId:String},{timestamps:true});
sessionSchema.index({scope:1,target:1},{unique:true});
const receiptSchema=new mongoose.Schema({_id:String,payment:{type:mongoose.Schema.Types.ObjectId,index:true},owner:mongoose.Schema.Types.ObjectId,requestKey:String,baseProofId:String,data:{type:Buffer,select:false},mime:String,hash:String,reference:String,referenceKey:{type:String,index:true},submittedAt:Date,reviewedAt:Date,reviewedBy:String,reviewedById:mongoose.Schema.Types.ObjectId,decision:String,reason:String,duplicateImage:Boolean,duplicateReference:Boolean,expiresAt:Date},{timestamps:true});
receiptSchema.index({payment:1,requestKey:1},{unique:true});
receiptSchema.index({expiresAt:1},{expireAfterSeconds:0});
receiptSchema.index({hash:1,submittedAt:1});
export const MobankingSession=mongoose.models.MobankingSession||mongoose.model('MobankingSession',sessionSchema);
export const MobankingReceipt=mongoose.models.MobankingReceipt||mongoose.model('MobankingReceipt',receiptSchema);
const fail=(m,code=409)=>{throw new ErrorHandler(m,code);};
const same=(a,b)=>String(a?._id||a)===String(b?._id||b);
const db=scope=>scope==='hub'?Job:Order;
const cents=(scope,t)=>scope==='hub'?t.quote?.totalCents:Math.round(t.totalAmount*100);
const currentProof=(scope,t)=>scope==='hub'?t.receipt?.proofId:t.paymentProof?.proofId;
const paid=(scope,t)=>scope==='hub'?['Paid','Refunded'].includes(t.payment):['Paid','Refunded'].includes(t.paymentInfo?.status);
const cancelled=(scope,t)=>scope==='hub'?t.status==='Cancelled':t.orderStatus==='Cancelled';
const accepted=(scope,t)=>scope==='retail'||['Confirmed','Assigned','PickedUp','Completed'].includes(t.status);
export const referenceKey=v=>String(v||'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,120);
async function target(scope,id,user,staff=false){
 if(!['retail','hub'].includes(scope)||!mongoose.isValidObjectId(id))fail('Invalid payment identifier.',400);
 const t=await db(scope).findById(id);
 if(!t||t.paymentMethod!=='NBD'||(!same(t.user,user._id)&&!(staff&&can(user,'finance'))))fail('Mobanking order not found.',404);
 return t;
}
function eligible(scope,t){
 if(paid(scope,t)||cancelled(scope,t)||!accepted(scope,t))fail('This order cannot accept a Mobanking payment. Contact the store before sending money.');
 if(!Number.isSafeInteger(cents(scope,t))||cents(scope,t)<1)fail('A confirmed positive total is required before payment.');
}
async function notice(scope,t,message){try{if(scope==='hub')await notifyHub(t,message);else await notifyOrder(t,message);}catch{console.error('Mobanking notification could not be queued.');}}
async function sessionFor(scope,id){return MobankingSession.findOne({scope,target:id});}
function receiptMeta(r){return {id:r._id,mime:r.mime,createdAt:r.createdAt,submittedAt:r.submittedAt,reference:r.reference||'',decision:r.decision,reason:r.reason,reviewedAt:r.reviewedAt,reviewedBy:r.reviewedBy};}
export async function bankState(scope,id,user){
 const t=await target(scope,id,user,true),s=await sessionFor(scope,id),finance=can(user,'finance');
 const proof=scope==='hub'?t.receipt:t.paymentProof;
 const receipts=s?await MobankingReceipt.find({payment:s._id,$or:[{submittedAt:{$exists:true}},{_id:s.draftId||''}]}).sort({createdAt:-1}).limit(12):[];
 const current=receipts.find(r=>r._id===currentProof(scope,t));
 const duplicateImage=finance&&current?Boolean(current.duplicateImage||await MobankingReceipt.exists({payment:{$ne:s._id},hash:current.hash,submittedAt:{$exists:true}})):false;
 const duplicateReference=finance&&current?.referenceKey?Boolean(current.duplicateReference||await MobankingReceipt.exists({payment:{$ne:s._id},referenceKey:current.referenceKey,submittedAt:{$exists:true}})):false;
 const reviewStatus=proof?.reviewStatus||(scope==='hub'?(t.payment==='Review'?'Pending':t.payment==='Paid'?'Approved':proof?.submittedAt?'Rejected':null):null);
 const submitted=Boolean(scope==='hub'?proof?.submittedAt:proof?.uploadedAt);
 const mismatch=Boolean(s&&s.totalCents!==cents(scope,t));
 const items=scope==='hub'?(t.items||[]):(t.orderItems||[]);
 const description=t.businessName||(items[0]?.name?`${items[0].name}${items.length>1?` + ${items.length-1} more item${items.length>2?'s':''}`:''}`:scope==='hub'?`${t.kind} request`:'Marketplace order');
 const allowed=!paid(scope,t)&&!cancelled(scope,t)&&accepted(scope,t)&&!mismatch;
 return {scope,id:String(t._id),description,orderReference:scope==='hub'?`TT-${t.kind.toUpperCase()}-${String(t._id).slice(-6).toUpperCase()}`:`TT-${String(t._id).slice(-8).toUpperCase()}`,paymentReference:s?.paymentReference||null,bank:s?.bank||BANK_DETAILS,totalXcd:(s?.totalCents??cents(scope,t))/100,
 claimedAt:s?.claimedAt,hasSession:Boolean(s),canSubmit:allowed,blockedReason:mismatch?'The order total changed. Contact the store before paying or submitting again.':!allowed?'This order is not currently available for payment. Contact the store if you already transferred.':null,
 status:paid(scope,t)?(scope==='hub'?t.payment:t.paymentInfo.status):submitted&&reviewStatus==='Pending'?'Review':reviewStatus==='Rejected'?'Rejected':s?.claimedAt?'Awaiting screenshot':'Awaiting payment',
 current:submitted?{id:currentProof(scope,t),reference:proof?.reference||'',submittedAt:scope==='hub'?proof?.submittedAt:proof?.uploadedAt,reviewStatus,reviewReason:proof?.reviewReason,reviewedAt:proof?.reviewedAt,reviewedBy:proof?.reviewedBy}:null,
 draft:receipts.find(r=>r._id===s?.draftId&&!r.submittedAt)?receiptMeta(receipts.find(r=>r._id===s.draftId)):null,
 ...(finance?{history:receipts.filter(r=>r.submittedAt).map(receiptMeta),warnings:{duplicateImage,duplicateReference}}:{})};
}
export async function startBank(scope,id,user){
 let t=await target(scope,id,user),s=await sessionFor(scope,id);
 if(paid(scope,t))return bankState(scope,id,user);
 eligible(scope,t);
 if(s){if(s.totalCents!==cents(scope,t))fail('The order amount changed. Contact the store before sending another payment.');return bankState(scope,id,user);}
 await assertGateway('NBD');await MobankingSession.init();
 if(scope==='retail')await withOrderLock(id,async o=>{eligible(scope,o);if(o.expiresAt&&o.expiresAt<=new Date())fail('This reservation expired. Contact the store before paying.');await ensureReserved(o);});
 try{s=await MobankingSession.create({scope,target:id,owner:t.user,totalCents:cents(scope,t),paymentReference:`TT-${scope==='hub'?'H':'M'}-${String(id).slice(-8).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,bank:BANK_DETAILS});}
 catch(e){if(e.code!==11000)throw e;s=await sessionFor(scope,id);}
 // Protect a referenced transfer from destructive deletion, while keeping the normal unpaid reservation period.
 if(scope==='retail')await Order.updateOne({_id:id,'paymentInfo.status':{$nin:['Paid','Refunded']}},{$set:{'paymentInfo.reference':s.paymentReference}});
 return bankState(scope,id,user);
}
export async function claimTransfer(scope,id,user){
 const t=await target(scope,id,user);eligible(scope,t);const s=await sessionFor(scope,id);
 if(!s)fail('Open the Mobanking instructions first.');if(s.totalCents!==cents(scope,t))fail('Order total changed. Contact the store.');
 if(!s.claimedAt){
  if(scope==='retail')await withOrderLock(id,async o=>{eligible(scope,o);await ensureReserved(o);o.expiresAt=undefined;o.paymentInfo.status='Verifying';await o.save();});
  if(scope==='hub'){const held=await Job.updateOne({_id:id,revision:t.revision,payment:{$nin:['Paid','Refunded']},status:{$in:['Confirmed','Assigned','PickedUp','Completed']},'quote.totalCents':s.totalCents},{$set:{checkout:{provider:'NBD',amountCents:s.totalCents,currency:'XCD',value:(s.totalCents/100).toFixed(2),startedAt:new Date()}},$inc:{revision:1}});if(!held.modifiedCount)fail('The request changed. Refresh before continuing; do not transfer again.');}
  const updated=await MobankingSession.updateOne({_id:s._id,claimedAt:{$exists:false}},{$set:{claimedAt:new Date()}});
  if(updated.modifiedCount)await notice(scope,t,'Mobanking transfer reported — screenshot still required. Do not send another payment.');
 }
 return bankState(scope,id,user);
}
export async function stageReceipt(scope,id,user,body){
 const t=await target(scope,id,user);eligible(scope,t);const s=await sessionFor(scope,id);
 if(!s||s.totalCents!==cents(scope,t))fail('Payment details changed. Reopen the order before uploading.');
 if(!/^[a-zA-Z0-9-]{16,80}$/.test(body.requestKey||''))fail('Invalid upload reference.',400);
 let proof;try{proof=decodeProof(body.image);}catch(e){fail(e.message,400);}
 const hash=crypto.createHash('sha256').update(proof.data).digest('hex'),reference=String(body.reference||'').trim().slice(0,120);
 await MobankingReceipt.init();let r=await MobankingReceipt.findOne({payment:s._id,requestKey:body.requestKey});
 if(r&&(r.hash!==hash||r.reference!==reference))fail('This upload reference has already been used. Choose the screenshot again.');
 if(!r){
  if(await MobankingReceipt.countDocuments({payment:s._id,submittedAt:{$exists:true}})>=10)fail('This order has many receipt submissions. Contact the store for help.');
  try{r=await MobankingReceipt.create({_id:crypto.randomUUID(),payment:s._id,owner:t.user,requestKey:body.requestKey,baseProofId:currentProof(scope,t)||'',...proof,hash,reference,referenceKey:referenceKey(reference),expiresAt:new Date(Date.now()+48*3600000)});}
  catch(e){if(e.code!==11000)throw e;r=await MobankingReceipt.findOne({payment:s._id,requestKey:body.requestKey});}
 }
 await MobankingSession.updateOne({_id:s._id},{$set:{draftId:r._id}});
 return {draftId:r._id,...await bankState(scope,id,user)};
}
export async function submitReceipt(scope,id,user,body){
 const t=await target(scope,id,user),s=await sessionFor(scope,id);
 if(!s||typeof body.draftId!=='string')fail('Attach a payment screenshot first.',400);
 const r=await MobankingReceipt.findOne({_id:body.draftId,payment:s._id,owner:user._id}).select('+data');
 if(!r?.data)fail('Your screenshot expired or was not uploaded. Attach it again.',400);
 // Retry is safe even if approval happened after a lost submission response.
 if(currentProof(scope,t)===r._id){await finalizeEvidence(r);return {received:true,reused:true,...await bankState(scope,id,user)};}
 eligible(scope,t);if(s.totalCents!==cents(scope,t))fail('Order total changed. Contact the store before submitting.');
 if(body.sent!==true)fail('Confirm that the transfer was sent for this order.',400);
 const duplicateImage=Boolean(await MobankingReceipt.exists({payment:{$ne:s._id},hash:r.hash,submittedAt:{$exists:true}}));
 const duplicateReference=Boolean(r.referenceKey&&await MobankingReceipt.exists({payment:{$ne:s._id},referenceKey:r.referenceKey,submittedAt:{$exists:true}}));
 await MobankingReceipt.updateOne({_id:r._id},{$set:{duplicateImage,duplicateReference}});
 let changed;
 if(scope==='retail'){
  changed=await withOrderLock(id,async o=>{
   eligible(scope,o);if(s.totalCents!==cents(scope,o))fail('Order amount changed. Contact the store.');
   if(currentProof(scope,o)===r._id)return o;
   if((currentProof(scope,o)||'')!==r.baseProofId)fail('The receipt changed on another device. Refresh before submitting.');
   await ensureReserved(o);await archiveLegacy(scope,o,s);
   o.paymentProof={proofId:r._id,data:r.data,mime:r.mime,reference:r.reference,uploadedAt:new Date(),reviewStatus:'Pending'};
   o.paymentInfo.status='Verifying';o.expiresAt=undefined;
   o.timeline.push({message:'Mobanking payment evidence received. Awaiting verification of actual bank funds.'});await o.save();return o;
  });
 }else{
  if((currentProof(scope,t)||'')!==r.baseProofId)fail('The receipt changed. Refresh before submitting.');
  await archiveLegacy(scope,t,s);
  changed=await Job.findOneAndUpdate({_id:id,user:user._id,revision:t.revision,payment:{$nin:['Paid','Refunded']},status:{$in:['Confirmed','Assigned','PickedUp','Completed']},'quote.totalCents':s.totalCents},{$set:{receipt:{proofId:r._id,data:r.data,mime:r.mime,submittedAt:new Date(),reference:r.reference,reviewStatus:'Pending'},payment:'Review',checkout:{provider:'NBD',amountCents:s.totalCents,currency:'XCD',value:(s.totalCents/100).toFixed(2),startedAt:t.checkout?.startedAt||new Date()}},$inc:{revision:1},$push:{timeline:{message:'Mobanking payment evidence received. Awaiting verification of actual bank funds.',at:new Date()}}},{new:true});
  if(!changed)fail('The request changed. Refresh and retry; do not transfer again.');
 }
 await MobankingReceipt.updateOne({_id:r._id},{$set:{duplicateImage,duplicateReference}});
 await finalizeEvidence(r);await notice(scope,changed,'Mobanking payment evidence received — awaiting bank verification.');
 return {received:true,...await bankState(scope,id,user)};
}
async function finalizeEvidence(r){await MobankingReceipt.updateOne({_id:r._id},{$set:{submittedAt:r.submittedAt||new Date()},$unset:{expiresAt:1}});}
async function archiveLegacy(scope,t,s){
 const proofId=currentProof(scope,t);if(proofId&&await MobankingReceipt.exists({_id:proofId,payment:s._id}))return;
 const loaded=await db(scope).findById(t._id).select(scope==='hub'?'+receipt.data':'+paymentProof.data'),p=scope==='hub'?loaded?.receipt:loaded?.paymentProof;
 if(!p?.data)return;
 const archiveId=proofId||`legacy-${s._id}`;
 await MobankingReceipt.updateOne({_id:archiveId},{$setOnInsert:{payment:s._id,owner:t.user,requestKey:archiveId,data:p.data,mime:p.mime,hash:crypto.createHash('sha256').update(p.data).digest('hex'),reference:p.reference,referenceKey:referenceKey(p.reference),submittedAt:p.uploadedAt||p.submittedAt||new Date(),decision:p.reviewStatus,reason:p.reviewReason,reviewedAt:p.reviewedAt,reviewedBy:p.reviewedBy}},{upsert:true});
}
export async function reviewRequirements(scope,id,proofId,body){
 if(body.bankVerified!==true)fail('Confirm that the actual bank transfer was checked before approving.',400);
 const s=await sessionFor(scope,id);if(!s)return;const r=await MobankingReceipt.findOne({_id:proofId,payment:s._id});
 if(!r)return;
 const duplicate=Boolean(await MobankingReceipt.exists({payment:{$ne:s._id},submittedAt:{$exists:true},$or:[{hash:r.hash},...(r.referenceKey?[{referenceKey:r.referenceKey}]:[])]}));
 if((duplicate||r.duplicateImage||r.duplicateReference)&&body.duplicateAcknowledged!==true)fail('Review the duplicate-evidence warning and acknowledge the bank check before approving.',400);
}
export async function recordBankReview(scope,id,proofId,decision,user,reason){
 const s=await sessionFor(scope,id);if(!s||!proofId)return;
 await MobankingReceipt.updateOne({_id:proofId,payment:s._id},{$set:{decision,reason:String(reason||'').slice(0,500),reviewedAt:new Date(),reviewedBy:user.name||'Authorised staff',reviewedById:user._id}});
}
export async function legacyReceiptUpload(scope,id,user,body){
 await startBank(scope,id,user);
 const staged=await stageReceipt(scope,id,user,{...body,requestKey:body.requestKey||crypto.randomUUID()});
 return submitReceipt(scope,id,user,{draftId:staged.draftId,sent:true});
}
export async function streamReceipt(req,res){
 const {scope,id,evidence}=req.params;await target(scope,id,req.user,true);const s=await sessionFor(scope,id);
 const r=s?await MobankingReceipt.findOne({_id:evidence,payment:s._id}).select('+data'):null;
 if(!r?.data)fail('Screenshot not found.',404);
 res.set({'Content-Type':r.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'inline','Content-Security-Policy':"default-src 'none'; sandbox"}).send(r.data);
}
export const getState=async(req,res)=>res.set('Cache-Control','private, no-store').json(await bankState(req.params.scope,req.params.id,req.user));
export const start=async(req,res)=>res.json(await startBank(req.params.scope,req.params.id,req.user));
export const transferred=async(req,res)=>res.json(await claimTransfer(req.params.scope,req.params.id,req.user));
export const draft=async(req,res)=>res.json(await stageReceipt(req.params.scope,req.params.id,req.user,req.body));
export const submit=async(req,res)=>res.json(await submitReceipt(req.params.scope,req.params.id,req.user,req.body));

export async function editDraft(req,res){
 const {scope,id}=req.params;const t=await target(scope,id,req.user);eligible(scope,t);const s=await sessionFor(scope,id);
 if(!s)fail('Open payment instructions first.');
 const reference=String(req.body.reference||'').trim().slice(0,120);
 const r=await MobankingReceipt.findOneAndUpdate({_id:req.body.draftId,payment:s._id,owner:req.user._id,submittedAt:{$exists:false}},{$set:{reference,referenceKey:referenceKey(reference)}},{new:true});
 if(!r)fail('This screenshot changed or was already submitted. Refresh the order.');
 res.json(await bankState(scope,id,req.user));
}

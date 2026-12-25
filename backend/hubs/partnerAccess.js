import crypto from 'node:crypto';
import mongoose from 'mongoose';
import User from '../models/user.js';
import {Business,RestaurantAccount} from './models.js';
import {businessKind} from './storeRules.js';
import {fail,integer,text} from './rules.js';
import {fullAdmin,can} from './permissions.js';
import {queueMail} from '../services/mailOutbox.js';

export const sid=v=>String(v?._id||v||'');
export const foodBusiness=b=>Boolean(b&&businessKind(b)==='food');
export const activeBusiness=b=>b.status==='Approved'&&!b.archived;
export const hasRole=(role,...roles)=>roles.includes(role);
export const activePayout=doc=>(doc?.payouts||[]).find(p=>['Requested','Processing'].includes(p.status));
export const roleFor=(b,doc,user)=>sid(b?.owner)===sid(user)&&sid(user)?'owner':doc?.partner?.members?.find(m=>sid(m.user)===sid(user))?.role;
export const privateAccount=id=>RestaurantAccount.findById(id).select('+partner +payouts').lean();
export async function partnerContext(req,roles=[],{admin=false,active=false}={}){
 const business=await Business.findById(req.params.business||req.params.id).lean();
 if(!foodBusiness(business))fail('Restaurant not found.',404);
 const account=await privateAccount(business._id),role=roleFor(business,account,req.user._id);
 if(admin){if(!can(req.user,'finance')&&!can(req.user,'catalogue')&&!fullAdmin(req.user))fail('Partner administration access required.',403);}
 else if(!role||roles.length&&!roles.includes(role))fail('Restaurant access is not available for this account.',403);
 if(active&&!activeBusiness(business))fail('This restaurant is not approved and active.',409);
 return {business,account,role,revision:account?.revision||0};
}
export async function ensureAccount(id){
 try{await RestaurantAccount.updateOne({_id:id},{$setOnInsert:{revision:0,entries:[]}},{upsert:true});}catch(e){if(e.code!==11000)throw e;}
}
export async function updatePartnerAccount(ctx,revision,update,guard={}){
 if(integer(revision,0,1e9)!==ctx.revision)fail('Restaurant account changed. Refresh and try again.',409);
 await ensureAccount(ctx.business._id);
 const result=await RestaurantAccount.updateOne({_id:ctx.business._id,revision:ctx.revision,...guard},{...update,$inc:{revision:1}},{runValidators:true});
 if(!result.modifiedCount)fail('Restaurant account changed. Refresh and try again.',409);
}
export const noActivePayout={payouts:{$not:{$elemMatch:{status:{$in:['Requested','Processing']}}}}};
function encryptionKey(){
 const secret=process.env.HUB_BANK_ENCRYPTION_KEY||process.env.JWT_SECRET;if(!secret)fail('Bank storage encryption is not configured.',503);
 return Buffer.from(crypto.hkdfSync('sha256',Buffer.from(secret),Buffer.from('tactical-trends'),Buffer.from('restaurant-nbd-account-v1'),32));
}
export function sealBank(bank){
 const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',encryptionKey(),iv),ciphertext=Buffer.concat([cipher.update(JSON.stringify({account:bank.account,mobileId:bank.mobileId||''}),'utf8'),cipher.final()]);
 return {holder:bank.holder,kind:bank.kind,last4:bank.account.slice(-4),mobileLast4:bank.mobileId?.slice(-4),accountCipher:[iv,cipher.getAuthTag(),ciphertext].map(x=>x.toString('base64url')).join('.')};
}
export function openBank(bank){
 if(!bank?.accountCipher)return null;
 try{const [iv,tag,body]=bank.accountCipher.split('.').map(x=>Buffer.from(x,'base64url')),d=crypto.createDecipheriv('aes-256-gcm',encryptionKey(),iv);d.setAuthTag(tag);const plain=Buffer.concat([d.update(body),d.final()]).toString('utf8'),details=plain.startsWith('{')?JSON.parse(plain):{account:plain,mobileId:''};return {holder:bank.holder,kind:bank.kind,account:details.account,mobileId:details.mobileId||'',verified:Boolean(bank.verifiedAt)};}catch{fail('Bank details cannot be decrypted. Restore the configured encryption key before processing payments.',503);}
}
export function maskBank(bank){return bank?.accountCipher?{holder:bank.holder,account:'•••• '+bank.last4,kind:bank.kind,mobileId:bank.mobileLast4?'•••• '+bank.mobileLast4:'',verified:Boolean(bank.verifiedAt)}:null;}
export function bankFields(v){
 const holder=text(v.holder,100),account=text(v.account,40).replace(/[ -]/g,''),kind=v.kind,mobileId=text(v.mobileId,30).replace(/[ +()-]/g,'');
 if(!holder||!/^\d{4,24}$/.test(account)||!['Savings','Chequing'].includes(kind))fail('Enter the NBD account holder, account number and account type. Do not enter a PIN or password.');
 if(mobileId&&!/^\d{7,15}$/.test(mobileId))fail('Enter a valid optional Mobanking mobile ID.');return {holder,account,kind,mobileId};
}
export async function myRestaurants(req,res){
 const [owned,accounts]=await Promise.all([Business.find({owner:req.user._id}).lean(),RestaurantAccount.find({'partner.members.user':req.user._id}).select('+partner').lean()]);
 const linked=await Business.find({_id:{$in:accounts.map(a=>a._id)}}).lean();
 const unique=new Map([...owned,...linked].filter(foodBusiness).map(b=>[sid(b),b]));
 res.set('Cache-Control','private, no-store').json({restaurants:[...unique.values()].map(b=>({id:sid(b),name:b.name,status:b.status,archived:Boolean(b.archived),role:roleFor(b,accounts.find(a=>sid(a)===sid(b)),req.user._id)}))});
}
export async function teamView(ctx){
 const members=ctx.account?.partner?.members||[],ids=[...members.map(m=>m.user),ctx.business.owner].filter(Boolean);
 const users=await User.find({_id:{$in:ids}}).select('name email').lean();
 const rows=members.filter(m=>sid(m.user)!==sid(ctx.business.owner)).map(m=>({user:sid(m.user),role:m.role,name:users.find(u=>sid(u)===sid(m.user))?.name,email:users.find(u=>sid(u)===sid(m.user))?.email}));
 if(ctx.business.owner){const u=users.find(u=>sid(u)===sid(ctx.business.owner));rows.unshift({user:sid(ctx.business.owner),name:u?.name||'Original owner',email:u?.email,role:'owner',primary:true});}
 return rows;
}
export async function saveMember(req,res){
 const admin=Boolean(req._hubAdminPath?.startsWith('/partner-restaurants/'));
 if(admin&&!fullAdmin(req.user))fail('Full administrator access is required.',403);
 const ctx=await partnerContext(req,['owner'],{admin,active:!admin}),v=req.body,members=ctx.account?.partner?.members||[];
 let target,role=v.role;
 if(v.action==='revoke'){
  target=sid(v.user);if(!mongoose.isValidObjectId(target)||!members.some(m=>sid(m.user)===target))fail('Choose a linked staff member.',404);
  if(target===sid(req.user._id)||target===sid(ctx.business.owner))fail('Ask another authorised administrator to change your access.',409);
 }else if(v.action==='grant'){
  if(!['owner','manager','kitchen'].includes(role)||role==='owner'&&!admin)fail('Only Tactical Trends can grant owner access.',403);
  const email=text(v.email,254).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('Enter the staff member’s registered email.');
  const safe=email.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const matches=await User.find({email:{$regex:'^'+safe+'$',$options:'i'},role:'user'}).select('_id email').limit(2).lean();
  if(matches.length!==1)fail('Use a unique existing customer login. Ask the staff member to register first.',404);
  target=sid(matches[0]);if(target===sid(ctx.business.owner)||target===sid(req.user._id))fail('This account already has owner access.',409);
  const previous=members.find(m=>sid(m.user)===target);if(previous?.role==='owner'&&!admin)fail('Only Tactical Trends can change an owner.',403);
  if(members.length>=30&&!previous)fail('Contact Tactical Trends to add more staff.',409);
 }else fail('Choose grant or revoke.');
 if(!admin&&members.some(m=>sid(m.user)===target&&m.role==='owner'))fail('Only Tactical Trends can change an owner.',403);
 const next=members.filter(m=>sid(m.user)!==target);
 if(v.action==='grant')next.push({user:target,role,addedBy:req.user._id,addedAt:new Date()});
 await updatePartnerAccount(ctx,v.revision,{$set:{'partner.members':next},$push:{'partner.audit':{action:v.action,by:req.user._id,member:target,role,at:new Date()}}});
 if(v.action==='grant'){const u=await User.findById(target).select('email').lean();if(u?.email)await queueMail({email:u.email,subject:'Restaurant portal access granted',text:'Sign in to Tactical Trends Marketplace using your existing account, then open Business Centre. Your restaurant access is now available.'},`restaurant-access:${ctx.business._id}:${target}:${ctx.revision}`).catch(()=>{});}
 res.json({success:true});
}
export async function saveBank(req,res){
 const ctx=await partnerContext(req,['owner'],{active:true});
 if(activePayout(ctx.account))fail('Resolve the pending payout before changing bank details.',409);
 const bank=sealBank(bankFields(req.body));
 await updatePartnerAccount(ctx,req.body.revision,{$set:{'partner.bank':bank},$push:{'partner.audit':{action:'bank changed; verification required',by:req.user._id,at:new Date()}}},noActivePayout);
 res.json({success:true});
}
export async function verifyBank(req,res){
 const ctx=await partnerContext(req,[],{admin:true});if(!can(req.user,'finance'))fail('Finance access is required.',403);
 if(!ctx.account?.partner?.bank?.accountCipher||req.body.confirm!==true)fail('Verify account ownership and details with the restaurant first.');
 if(activePayout(ctx.account))fail('Resolve the pending payout before editing verification.',409);openBank(ctx.account.partner.bank);
 await updatePartnerAccount(ctx,req.body.revision,{$set:{'partner.bank.verifiedAt':new Date(),'partner.bank.verifiedBy':req.user._id},$push:{'partner.audit':{action:'bank verified',by:req.user._id,at:new Date()}}},noActivePayout);
 res.json({success:true});
}

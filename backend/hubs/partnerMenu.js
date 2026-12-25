import mongoose from 'mongoose';
import {Business,Menu} from './models.js';
import {ItemCost} from '../commercial/models.js';
import {costSnapshot} from '../commercial/rules.js';
import {recordCataloguePriceEdit} from '../commercial/pricingAudit.js';
import {menuFields} from './menuFields.js';
import {uploadImage} from './catalogueTools.js';
import {partnerContext,sid} from './partnerAccess.js';
import {can} from './permissions.js';
import {cents,integer,fail,text,image} from './rules.js';
import {weeklyHours} from './hours.js';

const clean=m=>{const o=m?.toObject?m.toObject():{...m};delete o.partnerDraft;return o;};
export const priceShape=m=>JSON.stringify({price:m.priceCents,variants:(m.variants||[]).map(v=>[v.id,v.name,v.priceCents]),extras:(m.options||[]).map(o=>[o.name,o.priceCents])});
export function publicDraft(m){const d=m.partnerDraft;if(!d)return null;return {...d,item:sid(m),proposalRevision:d.revision,revision:m.revision,archived:m.archived,liveName:m.name,livePriceCents:m.priceCents,stale:d.revision!==m.revision};}
export async function partnerMenu(req,res){
 const ctx=await partnerContext(req,['owner','manager','kitchen']);
 const rows=await Menu.find({business:ctx.business._id,$or:[{archived:{$ne:true}},{'partnerDraft.status':'Pending'},{'partnerDraft.status':'Rejected'}]}).select('+partnerDraft').sort({category:1,name:1}).lean();
 res.set('Cache-Control','private, no-store').json({menu:rows.filter(m=>!m.archived).map(clean),drafts:ctx.role==='kitchen'?[]:rows.map(publicDraft).filter(Boolean)});
}
async function saveItem(ctx,old,fields,revision,extra={}){
 const updated=await Menu.findOneAndUpdate({_id:old._id,business:ctx.business._id,revision},{$set:{...fields,...extra},$inc:{revision:1}},{new:true,runValidators:true});
 if(!updated)fail('Menu changed. Refresh and retry.',409);return updated;
}
export async function editMenu(req,res){
 const ctx=await partnerContext(req,['owner','manager'],{active:true}),v=req.body;
 const old=v.id?await Menu.findOne({_id:v.id,business:ctx.business._id}).select('+partnerDraft').lean():null;
 if(v.id&&(!old||old.archived&&!old.partnerDraft))fail('Choose a menu item belonging to this restaurant.',404);
 const rev=old?integer(v.revision,0,1e9):0;
 if(old&&rev!==old.revision)fail('Menu changed. Refresh and retry.',409);
 const previous=old?.partnerDraft?.fields,validationOld=old?{...old,variants:[...(old.variants||[]),...(previous?.variants||[]).filter(v=>!old.variants?.some(x=>x.id===v.id))],options:old.archived?previous?.options:old.options}:null;
 const fields=await menuFields(v,ctx.business,validationOld);
 // Stable extra IDs let the Commercial centre record exact supplier costs after publication.
 fields.options=fields.options.map(o=>({...o,_id:o._id||new mongoose.Types.ObjectId()}));
 const proposedCost=v.supplierCost==null||String(v.supplierCost).trim()===''?null:cents(v.supplierCost);
 const costNote=text(v.costNote,600),proposal=!old||old.archived||priceShape(old)!==priceShape(fields)||proposedCost!==null||Boolean(costNote);
 if(proposal){
  const draft={fields,supplierCostCents:proposedCost,costNote,...(old?.partnerDraft?.costReviewRequired?{costReviewRequired:true,costRevisionAtApproval:old.partnerDraft.costRevisionAtApproval}:{}),status:'Pending',revision:old?rev+1:0,submittedAt:new Date(),submittedBy:req.user._id};
  const item=old?await saveItem(ctx,old,{},rev,{partnerDraft:draft}):await Menu.create({business:ctx.business._id,name:fields.name,category:fields.category,priceCents:fields.priceCents,archived:true,available:false,partnerDraft:draft});
  return res.json({success:true,proposal:true,item:sid(item)});
 }
 if(fields.available&&!old.available&&old.partnerDraft&&!await costReady(old))fail('Tactical Trends must record the agreed supplier costs before this item can be offered.',409);
 await saveItem(ctx,old,fields,rev);res.json({success:true,proposal:false});
}
async function costReady(item){
 const cost=await ItemCost.findById(`menu:${item._id}`).lean(),extras=(item.options||[]).map(o=>sid(o)),variants=item.variants?.length?item.variants.map(v=>v.id):[null];
 return (!item.partnerDraft?.costReviewRequired||Number(cost?.revision??-1)>item.partnerDraft.costRevisionAtApproval)&&variants.every(id=>costSnapshot(cost,id,extras).costKnown);
}
export async function availability(req,res){
 const ctx=await partnerContext(req,['owner','manager','kitchen'],{active:true}),v=req.body;
 if(typeof v.available!=='boolean')fail('Choose availability.');
 const item=await Menu.findOne({_id:req.params.item,business:ctx.business._id,archived:{$ne:true}}).select('+partnerDraft').lean();
 if(!item)fail('Menu item not found.',404);
 if(v.available&&item.partnerDraft&&!await costReady(item))fail('Supplier costs need to be recorded before this item can be offered.',409);
 let fields={available:v.available};
 if(v.variantId){if(!item.variants?.some(x=>x.id===v.variantId))fail('Variant not found.',404);fields={variants:item.variants.map(x=>({...x,available:x.id===v.variantId?v.available:x.available}))};}
 await saveItem(ctx,item,fields,integer(v.revision,0,1e9));res.json({success:true});
}
export async function archivePartnerItem(req,res){
 const ctx=await partnerContext(req,['owner','manager'],{active:true}),item=await Menu.findOne({_id:req.params.item,business:ctx.business._id,archived:{$ne:true}}).select('+partnerDraft').lean();
 if(!item)fail('Menu item not found.',404);
 await saveItem(ctx,item,{archived:true,available:false},integer(req.body.revision,0,1e9),item.partnerDraft?.status==='Pending'?{'partnerDraft.status':'Rejected','partnerDraft.reviewNote':'Item removed by restaurant'}:{});res.json({success:true});
}
export async function reviewMenu(req,res){
 if(!can(req.user,'catalogue'))fail('Catalogue permission required.',403);
 const ctx=await partnerContext(req,[],{admin:true,active:true}),v=req.body;
 const item=await Menu.findOne({_id:req.params.item,business:ctx.business._id}).select('+partnerDraft').lean(),draft=item?.partnerDraft;
 if(!item||draft?.status!=='Pending'||item.revision!==integer(v.revision,0,1e9))fail('Proposal changed. Refresh before reviewing.',409);
 const note=text(v.note,500);
 if(!['approve','reject'].includes(v.action)||!note)fail('Record a decision and agreement or review note.');
 const review={...draft,status:v.action==='approve'?'Approved':'Rejected',reviewedBy:req.user._id,reviewedAt:new Date(),reviewNote:note,revision:item.revision+1};
 if(v.action==='reject'){await saveItem(ctx,item,{},item.revision,{partnerDraft:review});return res.json({success:true});}
 if(draft.revision!==item.revision)fail('The live menu changed since this proposal. Reject it and ask the restaurant to resubmit.',409);
 if(v.confirm!==true)fail('Confirm the agreed public selling price before publishing.');
 const fields={...draft.fields,archived:false};
 const existingCost=await ItemCost.findById(`menu:${item._id}`).lean();
 if(draft.supplierCostCents!==null||draft.costNote){review.costReviewRequired=true;review.costRevisionAtApproval=existingCost?.revision??-1;}
 // A new/changed cost structure must be completed in Commercial centre before sale.
 if(draft.supplierCostCents!==null||draft.costNote||!await costReady({...fields,_id:item._id,partnerDraft:review}))fields.available=false;
 const updated=await saveItem(ctx,item,fields,item.revision,{partnerDraft:review});
 await recordCataloguePriceEdit('menu',item.archived?null:item,updated,req.user);
 res.json({success:true,available:updated.available});
}
export async function updateRestaurant(req,res){
 const ctx=await partnerContext(req,['owner','manager','kitchen'],{active:true}),b=ctx.business,v=req.body;
 if(typeof v.acceptingOrders!=='boolean')fail('Choose whether to accept orders.');
 const fields={acceptingOrders:v.acceptingOrders};
 if(ctx.role!=='kitchen'){
  if(v.hours!==undefined)fields.hours=text(v.hours,200);
  if(v.schedule!==undefined)fields.schedule=weeklyHours(v.schedule);
  if(v.description!==undefined)fields.description=text(v.description,1000);
  if(v.image!==undefined)fields.image=image(v.image);if(v.cardBanner!==undefined)fields.cardBanner=image(v.cardBanner);if(v.bannerPosition!==undefined)fields.bannerPosition=['top','center','bottom'].includes(v.bannerPosition)?v.bannerPosition:'center';
  if(v.phone!==undefined){fields.phone=text(v.phone,40);if(!fields.phone)fail('Enter the business contact phone.');}
 }
 const result=await Business.updateOne({_id:b._id,revision:integer(v.revision,0,1e9),status:'Approved',archived:{$ne:true}},{$set:fields,$inc:{revision:1}});
 if(!result.modifiedCount)fail('Restaurant settings changed. Refresh and retry.',409);res.json({success:true});
}
export async function photo(req,res){
 const ctx=await partnerContext(req,['owner','manager'],{active:true});req.catalogueBusiness=ctx.business._id;return uploadImage(req,res);
}

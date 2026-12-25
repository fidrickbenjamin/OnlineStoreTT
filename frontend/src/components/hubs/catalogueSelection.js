// Shared by the item panel and the basket writer. The server accepts one row
// per item/variant, with extras applied equally to every unit in that row.
export const basketLineKey=(itemId,variantId)=>`${itemId}:${variantId||'regular'}`;
export const availableVariants=item=>(item?.variants||[]).filter(v=>Boolean(v.available));
export const itemSoldOut=item=>!item||item.available===false||Boolean(item.variants?.length&&!availableVariants(item).length);
export function itemPriceBounds(item){
 const prices=(item.variants?.length?availableVariants(item):[item]).map(v=>v.priceCents).filter(v=>Number.isFinite(v));
 return prices.length?{low:Math.min(...prices),high:Math.max(...prices)}:null;
}
export function assessSelection({item,open,basket,variantId,quantity,options=[]}){
 const variant=availableVariants(item).find(v=>v.id===variantId),requiresVariant=Boolean(item?.variants?.length);
 const lineKey=basketLineKey(item?._id,variant?.id),existing=basket[lineKey],remaining=Math.max(0,30-(existing?.quantity||0));
 const allowed=new Set((item?.options||[]).map(o=>o._id)),unique=[...new Set(options)],validExtras=unique.every(o=>allowed.has(o));
 const sameExtras=!existing||(existing.options.length===unique.length&&existing.options.every(o=>unique.includes(o)));
 const total=((variant?.priceCents??item?.priceCents??0)+(item?.options||[]).filter(o=>unique.includes(o._id)).reduce((n,o)=>n+o.priceCents,0))*quantity;
 let reason='';
 if(itemSoldOut(item))reason='This item is currently unavailable.';
 else if(!open)reason='This business is currently closed. You can browse, but ordering is paused.';
 else if(requiresVariant&&!variant)reason='Choose an available option to continue.';
 else if(!requiresVariant&&variantId)reason='This option has changed. Choose the item again.';
 else if(!validExtras||unique.length>12)reason='An extra is no longer available. Review your choices.';
 else if(!sameExtras)reason='This option is already in your basket with different extras. Match those extras or edit the basket first. Extras apply to every unit in a basket line.';
 else if(!existing&&Object.keys(basket).length>=30)reason='Your basket has 30 different items or variants. Remove an item before adding another.';
 else if(!remaining)reason='You already have the maximum of 30 units of this option in your basket.';
 else if(!Number.isInteger(quantity)||quantity<1||quantity>remaining)reason=`Choose between 1 and ${remaining} more units.`;
 return {reason,variant,lineKey,existing,remaining,total,options:unique};
}
export function appendSelection(basket,selection){
 const checked=assessSelection({...selection,basket});if(checked.reason)return {basket,reason:checked.reason};
 const {item,quantity}=selection,{lineKey,variant,existing,options}=checked,name=variant?`${item.name} — ${variant.name}`:item.name;
 return {basket:{...basket,[lineKey]:{menu:item._id,variantId:variant?.id,quantity:(existing?.quantity||0)+quantity,options,name}},name};
}

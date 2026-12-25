import {variantFields} from './variants.js';
import {categoryFields} from './storeCategories.js';
import {storeItemFields} from './storeRules.js';
import {text,image,cents,fail} from './rules.js';
export async function menuFields(v,b,oldItem){
 if(!text(v.name))fail('Enter an item name.');
 if(!Array.isArray(v.options)||v.options.length>12)fail('Use at most 12 extras.');
 const variants=variantFields(v.variants,oldItem?.variants||[]);const category=await categoryFields(v,b);const fields={...storeItemFields(v,b),name:text(v.name,100),category:text(v.category,60)||'Menu',...category,description:text(v.description,600),image:image(v.image),...(v.cardBanner!==undefined?{cardBanner:image(v.cardBanner)}:{}),...(v.bannerPosition!==undefined?{bannerPosition:['top','center','bottom'].includes(v.bannerPosition)?v.bannerPosition:'center'}:{}),priceCents:variants.length?Math.min(...variants.map(x=>x.priceCents)):cents(v.price),variants,available:Boolean(v.available),options:v.options.map((o,index)=>{if(!text(o.name))fail('Name each extra.');const oldOptions=oldItem?.options||[],same=oldOptions.filter(old=>old.name===text(o.name,80)),occurrence=v.options.slice(0,index).filter(previous=>text(previous.name,80)===text(o.name,80)).length,existing=same[occurrence];return {...(existing?{_id:existing._id}:{}),name:text(o.name,80),priceCents:cents(o.price)};})};return fields;
}

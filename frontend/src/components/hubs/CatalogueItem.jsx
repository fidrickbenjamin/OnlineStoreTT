import React,{useId,useState} from 'react';
import {Modal} from 'react-bootstrap';
import HubMedia from './HubMedia';
import {money} from './HubUI';
import {assessSelection,availableVariants,basketLineKey,itemPriceBounds,itemSoldOut} from './catalogueSelection';
import './catalogueLayout.css';

export function cataloguePrice(item){
 const bounds=itemPriceBounds(item);
 if(!bounds)return 'Sold out';
 return bounds.low===bounds.high?money(bounds.low):`${money(bounds.low)} – ${money(bounds.high).replace(/^XCD\s*/,'')}`;
}
export function CatalogueTile({item,onOpen,store=false}){
 const soldOut=itemSoldOut(item),price=cataloguePrice(item);
 return <button type="button" className={`hub-catalogue-tile ${store?'hub-catalogue-row':'hub-catalogue-food-tile'}`} aria-haspopup="dialog" aria-label={`View ${item.name}, ${soldOut?'sold out':price}${store&&!soldOut?` / ${item.unit||'each'}`:''}`} onClick={e=>onOpen(item,e)}>
  <HubMedia as="span" src={item.image} alt="" fit={store?'contain':'cover'} icon={store?'box-seam':'cup-hot'} sizes={store?'112px':'(max-width: 767px) 46vw, 340px'}/>
  <span className="hub-catalogue-summary"><span className="hub-catalogue-name">{item.name}</span>{store&&item.description&&<span className="hub-catalogue-description">{item.description}</span>}<span className="hub-catalogue-price">{soldOut?'Sold out':price}{store&&!soldOut&&<small> / {item.unit||'each'}</small>}</span></span>
  {store&&<i className="bi bi-chevron-right hub-catalogue-chevron" aria-hidden="true"/>}
 </button>;
}
function ItemConfiguration({item,open,basket,onAdd,onClose,store,headingId}){
 const [selected,setSelected]=useState(''),[chosen,setChosen]=useState(null),[quantity,setQuantity]=useState(1),[expanded,setExpanded]=useState(false),[submitError,setSubmitError]=useState(''),optionsId=useId();
 const variants=item.variants||[],variant=availableVariants(item).find(v=>v.id===selected),existing=basket[basketLineKey(item._id,variant?.id)];
 const options=chosen??existing?.options??[],decision=assessSelection({item,open,basket,variantId:selected||undefined,quantity,options});
 const select=id=>{setSelected(id);setChosen(null);setQuantity(1);setSubmitError('');};
 const updateOptions=(id,checked)=>{setChosen(checked?[...options,id]:options.filter(o=>o!==id));setSubmitError('');};
 const hasPrice=!variants.length||Boolean(variant),visibleVariants=expanded?variants:variants.slice(0,4),max=Math.max(1,decision.remaining);
 return <>
  <Modal.Header closeButton><div><span className="hub-eyebrow">{store?'Product details':'Customise your order'}</span><Modal.Title as="h2" id={headingId}>{item.name}</Modal.Title><span className="hub-catalogue-detail-price">{itemSoldOut(item)?'Sold out':cataloguePrice(item)}{store&&!itemSoldOut(item)&&<small> / {item.unit||'each'}</small>}</span></div></Modal.Header>
  <Modal.Body className="hub-catalogue-detail-body">
   <HubMedia src={item.image} alt={item.name} fit={store?'contain':'cover'} icon={store?'box-seam':'cup-hot'} sizes="(max-width: 767px) 94vw, 590px" className="hub-catalogue-detail-media"/>
   {item.description&&<p className="hub-catalogue-full-description">{item.description}</p>}
   {store&&item.deliveryClass==='quote'&&<p className="hub-note">Delivery quote required for this product.</p>}
   {store&&item.deliveryClass==='large'&&<p className="hub-note">Extra delivery handling: {money(item.handlingCents)} per unit, calculated at checkout.</p>}
   {!!variants.length&&<fieldset className="hub-variant-choices"><legend>Choose your option</legend><div className="hub-variant-grid" id={optionsId}>{visibleVariants.map(v=><label key={v.id} className={`hub-variant-option ${variant?.id===v.id?'is-selected':''} ${!v.available?'is-sold-out':''}`}><input type="radio" name={optionsId} value={v.id} checked={variant?.id===v.id} disabled={!v.available||itemSoldOut(item)} onChange={()=>select(v.id)} aria-label={`${v.name} — ${money(v.priceCents)}${!v.available?' — Sold out':''}`}/><span><span className="hub-variant-name">{v.name}</span><span className="hub-variant-price">{money(v.priceCents)}</span>{!v.available&&<small>Sold out</small>}</span><i className={`bi bi-${variant?.id===v.id?'check-circle-fill':'circle'}`} aria-hidden="true"/></label>)}</div>{variants.length>4&&<button type="button" className="hub-variant-toggle" aria-controls={optionsId} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Show fewer options':`See all ${variants.length} options`}{!expanded&&variant&&!visibleVariants.some(v=>v.id===variant.id)?` · ${variant.name} selected`:''} <i className={`bi bi-chevron-${expanded?'up':'down'}`} aria-hidden="true"/></button>}</fieldset>}
   {!!item.options?.length&&<fieldset className="hub-catalogue-extras"><legend>{store?'Optional extras':'Sides & extras'}</legend><p>Extras are applied to each unit. Choose what you would like.</p>{item.options.map(o=><label className="hub-catalogue-extra" key={o._id}><input type="checkbox" disabled={!hasPrice||itemSoldOut(item)} checked={options.includes(o._id)} onChange={e=>updateOptions(o._id,e.target.checked)}/><span>{o.name}</span><strong>{o.priceCents?`+ ${money(o.priceCents)}`:'Included'}</strong></label>)}</fieldset>}
   <div className="hub-catalogue-quantity"><div><strong>Quantity</strong>{existing&&<small>{existing.quantity} already in your basket</small>}</div><div className="hub-catalogue-stepper"><button type="button" aria-label="Decrease quantity" disabled={quantity<=1} onClick={()=>setQuantity(q=>q-1)}>−</button><output aria-live="polite" aria-label="Quantity">{quantity}</output><button type="button" aria-label="Increase quantity" disabled={quantity>=max||!hasPrice||itemSoldOut(item)} onClick={()=>setQuantity(q=>Math.min(max,q+1))}>+</button></div></div>
   {submitError&&<p className="hub-error" role="alert">{submitError}</p>}
  </Modal.Body>
  <Modal.Footer><div className="hub-catalogue-buy"><span className="hub-catalogue-subtotal" aria-live="polite"><span>{hasPrice?'Item subtotal':'Select an option'}</span><strong>{hasPrice?money(decision.total):cataloguePrice(item)}</strong></span><button type="button" className="hub-btn hub-catalogue-add" disabled={Boolean(decision.reason)} onClick={()=>{const result=onAdd(item,variant?.id,quantity,options);if(result?.reason)setSubmitError(result.reason);else onClose();}}>Add to order <i className="bi bi-plus-lg" aria-hidden="true"/></button></div>{decision.reason&&<p className="hub-catalogue-reason" role="status">{decision.reason}</p>}</Modal.Footer>
 </>;
}
export default function CatalogueItemDialog({item,show,open,basket,onAdd,onClose,store=false,kind='food'}){
 const headingId=useId();
 return <Modal show={show} onHide={onClose} animation={false} restoreFocus centered className={`hub-catalogue-modal hub-catalogue-modal--${kind}`} aria-labelledby={headingId}>{item?<ItemConfiguration key={item._id} item={item} open={open} basket={basket} onAdd={onAdd} onClose={onClose} store={store} headingId={headingId}/>:<><Modal.Header closeButton><Modal.Title as="h2" id={headingId}>Item unavailable</Modal.Title></Modal.Header><Modal.Body>This item is no longer listed. Return to the catalogue to choose another.</Modal.Body></>}</Modal>;
}

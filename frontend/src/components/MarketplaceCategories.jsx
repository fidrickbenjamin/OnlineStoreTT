import React,{useEffect,useRef,useState} from 'react';
import {Modal} from 'react-bootstrap';
import {Link} from 'react-router-dom';
import {PRODUCT_CATEGORIES} from '../constants/constants';
import {keepDialogFocus} from './shared/dialogFocus';
import {rememberWelcome} from './shared/welcomeSession';
import './CategorySplash.css';
const featured=['Smart Phones','Agro Sales','Hardware','Grocery','School Supplies','Tactical','Home & Living','Fashion','Sports','Electronics'];
const icons={'Smart Phones':'phone','Agro Sales':'flower1',Hardware:'tools',Grocery:'basket2','School Supplies':'journal-bookmark',Tactical:'shield-check','Home & Living':'house-heart',Fashion:'handbag',Sports:'trophy',Electronics:'speaker',Accessories:'plug',Laptops:'laptop',Tablets:'tablet',Headphones:'headphones',Desktops:'pc-display','Gaming Accessories':'controller',Clothing:'bag',Utilities:'lamp'};
const label=key=>({Grocery:'Groceries',Tactical:'Tactical gear'})[key]||key;
export default function MarketplaceCategories({openRequest=0,closeRequest=0}){
 const [visible,setVisible]=useState(false),[search,setSearch]=useState(''),[all,setAll]=useState(false),request=useRef(0);
 useEffect(()=>{if(openRequest>request.current){request.current=openRequest;rememberWelcome();setSearch('');setAll(false);setVisible(true);}},[openRequest]);
 useEffect(()=>{if(closeRequest>0)setVisible(false);},[closeRequest]);
 const keys=Object.keys(PRODUCT_CATEGORIES).filter(k=>k!=='Property or Real Estate'),query=search.trim().toLowerCase();
 const shown=(all||query?keys:featured).filter(k=>`${k} ${label(k)} ${PRODUCT_CATEGORIES[k].join(' ')}`.toLowerCase().includes(query));
 const close=()=>setVisible(false);
 return <Modal show={visible} onHide={close} centered scrollable size="lg" animation={false} enforceFocus restoreFocus onKeyDown={keepDialogFocus} className="tt-explore-modal tt-retail-modal" backdropClassName="tt-explore-backdrop" style={{zIndex:2147482000}} aria-labelledby="tt-retail-title" aria-describedby="tt-retail-description"><Modal.Header className="tt-retail-header"><span className="tt-retail-eyebrow">Marketplace shopping</span><button type="button" className="tt-explore-close" onClick={close} aria-label="Close shopping categories">×</button><h1 id="tt-retail-title">Shop by category</h1><p id="tt-retail-description">Find the products you came for.</p></Modal.Header><Modal.Body className="tt-explore-body"><label className="tt-retail-search"><i className="bi bi-search" aria-hidden="true"/><span className="visually-hidden">Search shopping categories</span><input autoComplete="off" type="search" value={search} maxLength={100} onChange={e=>setSearch(e.target.value)} placeholder="Phones, groceries, home…"/></label><nav className="tt-retail-grid" aria-label="Shopping categories">{shown.map(k=><Link key={k} to={`/?skipSplash=true&category=${encodeURIComponent(k)}#products`} onClick={close}><span className="tt-retail-icon"><i className={`bi bi-${icons[k]||'grid'}`} aria-hidden="true"/></span><span><strong>{label(k)}</strong><small>{PRODUCT_CATEGORIES[k].slice(0,3).join(' · ')}</small></span></Link>)}</nav>{!shown.length&&<div className="tt-explore-feedback" role="status"><strong>No matching categories.</strong><span>Try another product type or clear your search.</span><button type="button" onClick={()=>setSearch('')}>Clear search</button></div>}{!query&&<button type="button" className="tt-retail-expand" onClick={()=>setAll(v=>!v)} aria-expanded={all}>{all?'Show popular categories':`View all ${keys.length} categories`}</button>}</Modal.Body><Modal.Footer className="tt-explore-footer"><span>Product categories belong to Marketplace.</span><button type="button" onClick={close}>Continue browsing</button></Modal.Footer></Modal>;
}

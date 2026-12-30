import React,{useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import HubIcon from './HubIcon';
import {hubImageUrl} from '../hubs/HubMedia';
export const WELCOME_DESTINATIONS=[
 {key:'marketplace',name:'Marketplace',detail:'Browse products and offers',path:'/?skipSplash=true'},
 {key:'food',name:'Food Hub',detail:'Restaurants & meals',path:'/food-hub'},
 {key:'convenience',name:'Convenience Hub',detail:'Groceries & essentials',path:'/convenience-hub'},
 {key:'hardware',name:'Hardware Hub',detail:'Tools & materials',path:'/hardware-hub'},
 {key:'services',name:'Service Hub',detail:'Businesses & professionals',path:'/service-hub'},
 {key:'ride',name:'Ride Hub',detail:'Request a taxi ride',path:'/ride-hub'},
 {key:'delivery',name:'Delivery Hub',detail:'Pickup & delivery',path:'/delivery-hub'},
 {key:'auction',name:'Auction Hub',detail:'Live bidding & exclusive finds',path:'/auction-hub'},
];
export function defaultWelcomeCover(key){return {key,mode:'default',url:'',focusX:50,focusY:50};}
export function welcomeImage(cover,key,width=960){
 if(cover?.mode==='icon')return '';
 if(cover?.mode==='custom')return /^https:\/\//i.test(cover.url||'')?hubImageUrl(cover.url,width):'';
 if(key==='auction')return '/images/welcome/auction.svg';
 return `/images/welcome/${key}-${width}.webp`;
}
export default function WelcomeCard({destination,cover,featured=false,onChoose,preview=false}){
 const src=welcomeImage(cover,destination.key),[failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[src]);
 const photo=Boolean(src&&!failed),custom=cover?.mode==='custom';
 const responsive=photo&&(custom||destination.key!=='auction')&&(!custom||hubImageUrl(cover.url,640)!==cover.url);
 const Tag=preview?'div':Link;
 const props=preview?{}:{to:destination.path,onClick:onChoose};
 const point=n=>Math.max(0,Math.min(100,Number.isFinite(Number(n))?Number(n):50));
 return <Tag {...props} className={`tt-welcome-cover${featured?' is-featured':''}${photo?' has-photo':' is-fallback'}`}>
  {photo&&<img src={src} srcSet={responsive?[320,640,960].map(w=>`${welcomeImage(cover,destination.key,w)} ${w}w`).join(', '):undefined} sizes={featured?'(max-width: 767px) 90vw, 780px':'(max-width: 767px) 44vw, 260px'} alt="" width="1200" height="800" decoding="async" loading={featured?'eager':'lazy'} style={{objectPosition:`${point(cover?.focusX)}% ${point(cover?.focusY)}%`}} onError={()=>setFailed(true)}/>}
  <span className="tt-welcome-cover-shade" aria-hidden="true"/>
  <span className="tt-welcome-cover-copy"><span className="tt-welcome-cover-title"><HubIcon kind={destination.key}/><strong>{destination.name}</strong></span><small>{destination.detail}</small></span>
 </Tag>;
}

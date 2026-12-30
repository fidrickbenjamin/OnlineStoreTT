import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router-dom';
import { fullAdmin } from '../hubs/adminAccess';
import './adminResponsive.css';

const menuItems = [
    {name:'Dashboard',url:'/admin/dashboard',icon:'bi-speedometer',group:'Overview'},
    {name:'Orders',url:'/admin/orders',icon:'bi-receipt-cutoff',group:'Marketplace'},
    {name:'Products',url:'/admin/products',icon:'bi-box-fill',group:'Marketplace'},
    {name:'New Product',url:'/admin/product/new',icon:'bi-folder-plus',group:'Marketplace'},
    {name:'Reviews',url:'/admin/reviews',icon:'bi-star-fill',group:'Marketplace'},
    {name:'Property Inquiries',url:'/admin/property_inquiries',icon:'bi-chat-square-text',group:'Marketplace'},
    {name:'Hub Operations',url:'/admin/hubs',icon:'bi-truck',group:'Operations'},
    {name:'Auction Operations',url:'/admin/auctions',icon:'bi-hammer',group:'Operations'},
    {name:'Users',url:'/admin/users',icon:'bi-person-circle',group:'Management'},
    {name:'Appearance',url:'/admin/appearance',icon:'bi-palette',group:'Management'},
    {name:'Promotions',url:'/admin/promotions',icon:'bi-tags',group:'Management'},
];

export default function AdminLayout({children}) {
    const {user}=useSelector(s=>s.auth);
    const {pathname}=useLocation();
    const [expanded,setExpanded]=useState(false);
    const items=fullAdmin(user)?menuItems:menuItems.filter(item=>item.url==='/admin/hubs');
    const active=items.find(item=>pathname===item.url||pathname.startsWith(item.url+'/'));
    useEffect(()=>setExpanded(false),[pathname]);
    return <div className="tt-admin-shell">
        <header className="tt-admin-header">
            <div className="tt-admin-brand"><span className="tt-admin-brand-icon" aria-hidden="true"><i className="bi bi-speedometer2"/></span><div><span className="tt-admin-kicker">Tactical Trends · Management</span><strong>Admin workspace</strong><span className="tt-admin-current">{active?.name||'Administration'}</span></div></div>
            <button type="button" className="tt-admin-nav-toggle" aria-expanded={expanded} aria-controls="tt-admin-navigation" onClick={()=>setExpanded(value=>!value)}><i className={`bi ${expanded?'bi-x-lg':'bi-list'}`} aria-hidden="true"/>{expanded?'Close':'Menu'}</button>
        </header>
        <div className="tt-admin-body">
            <aside id="tt-admin-navigation" className={`tt-admin-sidebar${expanded?' is-open':''}`}>
                <nav aria-label="Admin navigation">
                    {[...new Set(items.map(item=>item.group))].map(group=><div className="tt-admin-nav-group" key={group}><span>{group}</span>{items.filter(item=>item.group===group).map(item=><Link to={item.url} key={item.url} aria-current={active?.url===item.url?'page':undefined} className={active?.url===item.url?'is-active':''} onClick={()=>setExpanded(false)}><i className={`bi ${item.icon}`} aria-hidden="true"/><span>{item.name}</span>{active?.url===item.url&&<i className="bi bi-chevron-right tt-admin-nav-arrow" aria-hidden="true"/>}</Link>)}</div>)}
                </nav>
            </aside>
            <div className="tt-admin-content user-dashboard">{children}</div>
        </div>
    </div>;
}

import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Button,Field,Feedback,useAction,coins,money} from './AuctionUI';

export const categoryOf = item => item?.category || 'secure';
export const categoryName = category => ({secure:'Secure Auction',open:'Open Auction',practice:'Practice Auction'})[category] || 'Secure Auction';
export const categoryEnabled = (cfg, category) => category==='secure'?cfg?.enabled:category==='open'?cfg?.openEnabled:cfg?.practiceEnabled;
export const roomLink = room => `/auction-hub/live/${room._id}${categoryOf(room)==='practice'?'?practice=1':''}`;
export function CategoryBadge({category='secure'}){
  return <span className={`auc-category-badge ${category}`}><i className={`bi ${category==='secure'?'bi-shield-check':category==='practice'?'bi-mortarboard':'bi-hammer'}`} aria-hidden="true"/> {categoryName(category)}</span>;
}
export function BudgetCards({wallet,budgets,showPractice}){
  const open=budgets?.open||{};
  return <div className="auc-wallet-grid"><section className="auc-wallet"><span><i className="bi bi-shield-check"/> SECURE WALLET · @{wallet.handle}</span><strong>{coins(wallet.available)}</strong><small>Available verified coins · EC$1 per coin</small><div className="auc-line"><span>Reserved verified funds</span><b>{coins(wallet.reserved)}</b></div></section><section className="auc-wallet auc-open-wallet"><span><i className="bi bi-hammer"/> OPEN AUCTION BUDGET</span><strong>{coins(open.available)}</strong><small>Available bidding credits · no cash value</small><div className="auc-line"><span>Held for leading bids</span><b>{coins(open.reserved)}</b></div><div className="auc-line"><span>Committed to unpaid wins</span><b>{coins(open.committed)}</b></div><div className="auc-line"><span>Paid purchases this budget</span><b>{coins(open.spent)}</b></div>{open.suspended&&<p role="alert">Bidding suspended: {open.restrictionNote}</p>}</section>{showPractice&&<section className="auc-wallet auc-practice-wallet"><span>PRACTICE · SIMULATED</span><strong>{coins(budgets?.practice?.available)}</strong><small>No real payments or deliveries</small><div className="auc-line"><span>Held / committed</span><b>{coins(budgets?.practice?.reserved)} / {coins(budgets?.practice?.committed)}</b></div></section>}</div>;
}
export function BudgetForm({category='open',budget={},config,refresh,onDone}){
  const testing=category==='practice', cap=testing?1000000:(config?.openCapCents||50000)/100;
  const held=(budget.reserved||0)+(budget.committed||0), spent=held?(budget.spent||0):0, current=(budget.available||0)+held+spent;
  const [value,setValue]=useState(String(current/100||Math.min(100,cap))),[agreed,setAgreed]=useState(false),a=useAction(refresh);
  const n=Number(value), valid=Number.isFinite(n)&&n>=Math.max(1,(held+spent)/100)&&n<=cap&&/^\d+(?:\.\d{1,2})?$/.test(value);
  return <form className="auc-budget-form" onSubmit={async e=>{e.preventDefault();if(!valid||!agreed)return;const result=await a.act('/budget',{category,amount:value,terms:true,termsRevision:config?.termsRevision,revision:budget.revision||0});if(result)onDone?.();}}>
    <div className="auc-budget-title"><CategoryBadge category={category}/><h2>{testing?'Set your practice budget':'Get ready to bid'}</h2><p>{testing?'Every credit and payment in practice is simulated.':'No upfront transfer required. Choose the amount you can afford to pay if you win.'}</p></div>
    <div className="auc-budget-options">{[25,50,100,250,500,1000].filter(x=>x<=cap&&x>=(held+spent)/100).map(x=><button type="button" key={x} className={Number(value)===x?'selected':''} onClick={()=>setValue(String(x))} aria-pressed={Number(value)===x}>{money(x*100)}</button>)}</div>
    <Field label="Total bidding budget (XCD)" type="number" required min={Math.max(1,(held+spent)/100)} max={cap} step=".01" value={value} onChange={e=>setValue(e.target.value)}/>
    <div className="auc-budget-amount"><strong>{valid?coins(Math.round(n*100)): '—'} coins</strong><small>{held? `Includes ${coins(held)} held/committed and ${coins(spent)} spent.`:'A spending limit; credits cannot be withdrawn or used to pay.'}</small></div>
    <p className="auc-note">{testing?'Practice does not create any payment obligation.':'Please auction responsibly. Your verified Secure Auction wallet stays untouched. The full winning price and any delivery charge remain payable.'}</p>
    <details className="auc-terms"><summary>{testing?'Practice rules':'Responsible bidding terms'}</summary><p style={{whiteSpace:'pre-wrap'}}>{testing?config?.practiceTerms:config?.openTerms}</p></details>
    <label className="auc-check"><input type="checkbox" checked={agreed} onChange={e=>setAgreed(e.target.checked)}/>{testing?'I understand that this is a simulation.':'I accept the terms, will bid within my means and will complete payment for items I win.'}</label>
    {budget.suspended&&<p className="auc-error">Your bidding privileges are suspended. Contact support.</p>}<Feedback error={a.error} message={a.message}/><Button type="submit" disabled={!valid||!agreed||a.busy||budget.suspended||!categoryEnabled(config,category)}>{a.busy?'Saving…':'Load bidding coins'}</Button>
  </form>;
}
export function BudgetModal({close,...props}){
  const ref=useRef(null),previous=useRef(null);
  useEffect(()=>{
    previous.current=document.activeElement;
    const prevOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
    ref.current?.focus();
    function key(e){if(e.key==='Escape'){e.preventDefault();close();}else if(e.key==='Tab'){
      const nodes=Array.from(ref.current?.querySelectorAll('button:not(:disabled),input:not(:disabled),summary,[href]')||[]);
      const first=nodes[0],last=nodes[nodes.length-1];if(!first)return;
      if(e.shiftKey&&(document.activeElement===first||document.activeElement===ref.current)){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }}
    document.addEventListener('keydown',key);return()=>{document.body.style.overflow=prevOverflow;document.removeEventListener('keydown',key);previous.current?.focus?.();};
  // Modal owns focus for its lifetime.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  return createPortal(<div className="auc-budget-overlay"><section role="dialog" aria-modal="true" aria-label="Set bidding budget" className="auc-budget-modal" ref={ref} tabIndex={-1}><button type="button" className="auc-budget-close" aria-label="Close budget prompt" onClick={close}>×</button><BudgetForm {...props} onDone={close}/></section></div>,document.body);
}

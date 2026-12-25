import React,{useContext,useEffect,useRef,useState} from 'react';
import {Modal} from 'react-bootstrap';
import {Link,useLocation} from 'react-router-dom';
import {useHubNavigation} from './hubs/HubNavigation';
import {SeasonalContext} from './seasonal/SeasonalContext';
import {keepDialogFocus} from './shared/dialogFocus';
import {rememberWelcome,shouldWelcome} from './shared/welcomeSession';
import HubIcon from './shared/HubIcon';
import './CategorySplash.css';
const destinations={
 food:{name:'Food Hub',detail:'Restaurants & meals',path:'/food-hub'},
 convenience:{name:'Convenience Hub',detail:'Groceries & essentials',path:'/convenience-hub'},
 hardware:{name:'Hardware Hub',detail:'Tools & materials',path:'/hardware-hub'},
 services:{name:'Service Hub',detail:'Businesses & professionals',path:'/service-hub'},
 ride:{name:'Ride Hub',detail:'Request a taxi ride',path:'/ride-hub'},
 delivery:{name:'Delivery Hub',detail:'Pickup & delivery',path:'/delivery-hub'},
};
function seasonLabel(s){return s?.holidayName||s?.themeName||({madras:'Independence',carnival:'Carnival',christmas:'Christmas',newyear:'New Year',easter:'Easter'})[s?.theme]||'';}
// Kept under the existing filename so older imports remain compatible. Categories now have a separate component.
export default function CategorySplash({openRequest=0,closeRequest=0,autoOpen=true}){
 const location=useLocation(),season=useContext(SeasonalContext),nav=useHubNavigation();
 const [visible,setVisible]=useState(()=>shouldWelcome(location,autoOpen)),request=useRef(0),automatic=useRef(true);
 useEffect(()=>{if(visible)rememberWelcome();},[visible]);
 useEffect(()=>{if(openRequest>request.current){request.current=openRequest;automatic.current=false;setVisible(true);}},[openRequest]);
 useEffect(()=>{if(automatic.current&&(location.pathname!=='/'||location.search||location.hash))setVisible(false);},[location]);
 useEffect(()=>{if(closeRequest>0)setVisible(false);},[closeRequest]);
 // Config data must be verified before showing hub choices. Marketplace stays usable without it.
 const rows=nav.data?.hubs||[],checking=!nav.data&&!nav.error,failed=Boolean(nav.error);
 const enabled=rows.filter(h=>h.enabled===true&&destinations[h.key]);
 const close=()=>{rememberWelcome();setVisible(false);};
 const label=seasonLabel(season);
 return <Modal show={visible} onHide={close} centered scrollable size="lg" animation={false} restoreFocus enforceFocus onKeyDown={keepDialogFocus} className="tt-explore-modal" backdropClassName="tt-explore-backdrop" style={{zIndex:2147482000}} aria-labelledby="tt-explore-title" aria-describedby="tt-explore-description">
  <Modal.Header className="tt-explore-header"><div className="tt-explore-brand"><img src="/images/Tactical-Trends-Marketplace-Branding-Logol.png" alt="" width="38" height="42"/><span><strong>Tactical Trends</strong><small>Marketplace</small></span>{label&&<span className="tt-explore-season">{label}</span>}</div><button type="button" className="tt-explore-close" onClick={close} aria-label="Close welcome screen">×</button><h1 id="tt-explore-title">Where would you like to go?</h1><p id="tt-explore-description">Shop, order food, find services or arrange transport.</p></Modal.Header>
  <Modal.Body className="tt-explore-body"><Link to="/?skipSplash=true" className="tt-explore-marketplace" onClick={close}><span className="tt-explore-feature-icon"><HubIcon kind="marketplace"/></span><span><strong>Marketplace</strong><small>Browse products and offers</small></span><span className="tt-explore-feature-label" aria-hidden="true">Shop products</span></Link>
   <div className="tt-explore-section-label">Explore the hubs</div>
   {checking?<div className="tt-explore-feedback" role="status"><span className="tt-explore-loading" aria-hidden="true"/>Checking hub availability…<small>You can continue to Marketplace while we check.</small></div>:failed?<div className="tt-explore-feedback is-error" role="alert"><strong>Hub availability could not be loaded.</strong><span>Try again, or continue browsing Marketplace.</span><button type="button" onClick={()=>nav.refetch()} disabled={nav.isFetching}>{nav.isFetching?'Checking…':'Try again'}</button></div>:enabled.length?<nav className="tt-explore-grid" aria-label="Choose a hub">{enabled.map(h=>{const d=destinations[h.key];return <Link key={h.key} to={d.path} onClick={close} className={`tt-explore-card is-${h.key}`}><span className="tt-explore-card-icon"><HubIcon kind={h.key}/></span><span className="tt-explore-card-copy"><strong>{h.label||d.name}</strong><small>{d.detail}</small></span></Link>;})}</nav>:<p className="tt-explore-feedback" role="status">The hubs are currently paused. Marketplace is still available.</p>}
  </Modal.Body>
  <Modal.Footer className="tt-explore-footer"><span>Switch any time with <strong>Explore hubs</strong>.</span><Link to="/?skipSplash=true" onClick={close}>Continue to Marketplace</Link></Modal.Footer>
 </Modal>;
}

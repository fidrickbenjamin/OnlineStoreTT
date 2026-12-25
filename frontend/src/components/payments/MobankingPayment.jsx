import React,{useCallback,useEffect,useState} from 'react';
import MobankingModal from './MobankingModal';
import {bankRequest} from './mobankingApi';
import './Mobanking.css';
const labels={'Awaiting payment':'Awaiting payment','Awaiting screenshot':'Transfer reported — screenshot needed',Review:'Awaiting bank verification',Rejected:'More information needed',Paid:'Payment verified',Refunded:'Payment refunded'};
export default function MobankingPayment({scope='retail',id,eligible=true}){
 const [show,setShow]=useState(false),[data,setData]=useState(null),[error,setError]=useState('');
 const load=useCallback(()=>bankRequest(scope,id).then(d=>{setData(d);setError('');}).catch(e=>setError(e.message)),[scope,id]);
 useEffect(()=>{load();const timer=setInterval(load,15000);return()=>clearInterval(timer);},[load]);
 return <section className="tt-mb-resume"><h3>Mobanking payment</h3>{error&&<p role="alert">{error}</p>}<p><strong>{labels[data?.status]||'Checking payment status…'}</strong></p>{data?.current?.reviewReason&&<p>Store note: {data.current.reviewReason}</p>}{data?.status==='Review'&&<p>Your screenshot has been received. Please do not transfer again while the store verifies the bank payment.</p>}{data?.status==='Awaiting screenshot'&&<p>Your transfer has been reported. Attach your confirmation to complete the evidence submission; do not send another transfer.</p>}{!eligible&&<p>Accept the final quote before opening payment instructions.</p>}{eligible&&data&&<button type="button" onClick={()=>setShow(true)}>{['Paid','Refunded'].includes(data.status)?'View payment update':data.status==='Review'?'View submission / replace screenshot':data.status==='Rejected'?'Correct payment evidence':'Open Mobanking payment'}</button>}{show&&<MobankingModal scope={scope} id={id} onClose={()=>{setShow(false);load();}} onSubmitted={load}/>}<p><small>Screenshot submission is not payment approval. Authorised staff check the actual bank transfer.</small></p></section>;
}

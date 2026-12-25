import React,{useState} from 'react';
import toast from 'react-hot-toast';
import {Field,ErrorBox,useAction} from './HubUI';
import ItemPhotoEditor from './ItemPhotoEditor';
import WelcomeCard,{WELCOME_DESTINATIONS,defaultWelcomeCover} from '../shared/WelcomeCard';
import '../shared/welcomeCovers.css';
export default function WelcomeAppearance({settings}){
 const [covers,setCovers]=useState(()=>WELCOME_DESTINATIONS.map(d=>({...defaultWelcomeCover(d.key),...(settings.welcomeCovers||[]).find(c=>c.key===d.key)})));
 const [selected,setSelected]=useState('marketplace'),[uploading,setUploading]=useState(false),[message,setMessage]=useState(''),[act,state]=useAction();
 const cover=covers.find(c=>c.key===selected),base=WELCOME_DESTINATIONS.find(d=>d.key===selected),destination={...base,name:settings.hubPresentation?.find(h=>h.key===selected)?.label||base.name};
 const busy=uploading||state.isLoading;
 const edit=fields=>{setMessage('');setCovers(rows=>rows.map(c=>c.key===selected?{...c,...fields}:c));};
 return <section className="hub-panel welcome-editor" aria-labelledby="welcome-appearance-title"><h2 id="welcome-appearance-title">Welcome screen appearance</h2><p>Choose artwork for the seven welcome destinations. Recommended: <strong>1200 × 800 pixels, landscape (3:2)</strong>. Keep subjects near the centre and leave text out of the artwork; the website adds readable labels.</p><p>Bundled covers work immediately. Custom uploads use your existing image storage and are resized before upload. Visibility and ordering stay in the hub settings above. Property Hub remains in navigation.</p>
  <div className="welcome-editor-select" role="group" aria-label="Choose a welcome destination">{WELCOME_DESTINATIONS.map(d=><button key={d.key} type="button" disabled={busy} aria-pressed={selected===d.key} onClick={()=>setSelected(d.key)}>{settings.hubPresentation?.find(h=>h.key===d.key)?.label||d.name}</button>)}</div>
  <form onSubmit={async e=>{e.preventDefault();if(busy)return;const result=await act('/admin/welcome-covers',{revision:settings.revision,covers},'PUT');if(result){setMessage('Welcome appearance saved. Customers will see it when hub settings next refresh.');toast.success('Welcome appearance saved.');}}}>
   <fieldset disabled={busy}><legend>{destination.name} cover</legend><Field label="Cover style"><select value={cover.mode} onChange={e=>edit({mode:e.target.value})}><option value="default">Included default artwork</option><option value="custom">My uploaded image or image link</option><option value="icon">Icon fallback</option></select></Field></fieldset>
   {cover.mode==='custom'&&<ItemPhotoEditor key={selected} value={cover.url} onChange={url=>edit({url})} onBusyChange={setUploading} disabled={state.isLoading} label={`${destination.name} cover`} saveTarget="welcome appearance" uploadPath="/admin/welcome-covers/image"/>}
   {cover.mode!=='icon'&&<div className="hub-two welcome-cover-controls"><Field label={`Horizontal focus: ${cover.focusX}%`} type="range" min="0" max="100" step="1" value={cover.focusX} disabled={busy} onChange={e=>edit({focusX:Number(e.target.value)})}/><Field label={`Vertical focus: ${cover.focusY}%`} type="range" min="0" max="100" step="1" value={cover.focusY} disabled={busy} onChange={e=>edit({focusY:Number(e.target.value)})}/></div>}
   <p className="hub-note">Move the focus to keep the important subject visible. Previews show this draft; upload and preview do not publish it.</p>
   <div className="welcome-cover-previews"><div><h4>Desktop card preview</h4><WelcomeCard preview destination={destination} cover={cover} featured={selected==='marketplace'}/></div><div className="welcome-mobile-preview"><h4>Phone card preview</h4><WelcomeCard preview destination={destination} cover={cover} featured={selected==='marketplace'}/></div></div>
   <div className="hub-actions welcome-cover-reset"><button className="hub-btn light" type="button" disabled={busy} onClick={()=>edit(defaultWelcomeCover(selected))}>Restore default cover</button><button className="hub-btn light" type="button" disabled={busy} onClick={()=>edit({focusX:50,focusY:50})}>Centre image</button></div>
   <ErrorBox error={state.error}/>{message&&<p role="status" className="welcome-cover-status">{message}</p>}<button className="hub-btn" disabled={busy||covers.some(c=>c.mode==='custom'&&!c.url.trim())}>{uploading?'Uploading cover…':state.isLoading?'Saving…':'Save welcome appearance'}</button>
  </form>
 </section>;
}

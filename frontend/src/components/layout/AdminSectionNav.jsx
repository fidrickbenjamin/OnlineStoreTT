import React, {useId} from 'react';

// Each layout uses the same controlled section value; neither remounts the selected form.
export default function AdminSectionNav({sections,value,onChange,label='Section',onRefresh,refreshing=false}) {
 const id=useId();
 return <div className="tt-admin-section-nav">
  <div className="tt-admin-section-mobile"><label htmlFor={id}>{label}</label><select id={id} value={value||''} onChange={e=>onChange(e.target.value)}>{sections.map(([key,name])=><option value={key} key={key}>{name}</option>)}</select></div>
  <div className="tt-admin-section-desktop" role="group" aria-label={label}>{sections.map(([key,name])=><button type="button" key={key} aria-pressed={value===key} onClick={()=>onChange(key)}>{name}</button>)}</div>
  {onRefresh&&<button className="tt-admin-refresh" type="button" disabled={refreshing} onClick={onRefresh}><i className="bi bi-arrow-clockwise" aria-hidden="true"/> Refresh</button>}
 </div>;
}

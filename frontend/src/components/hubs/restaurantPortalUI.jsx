import React from 'react';
export const dominicaDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Dominica',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const ttTime=value=>value?new Date(value).toLocaleString('en-AG',{timeZone:'America/Dominica',dateStyle:'medium',timeStyle:'short'}):'';
export const restaurantPath=id=>`/partner-restaurants/${id}`;
export const restaurantActive=b=>b.status==='Approved'&&!b.archived;
export function PartnerStats({rows}){return <div className="rp-stats">{rows.map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>;}

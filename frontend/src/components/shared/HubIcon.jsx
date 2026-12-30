import React from 'react';
const paths={
 marketplace:<><path d="M3 10h18l-2-6H5l-2 6Zm1 0v10h16V10M9 20v-6h6v6"/><path d="M3 10c0 3 4 3 4 0 0 3 5 3 5 0 0 3 5 3 5 0 0 3 4 3 4 0"/></>,
 food:<><path d="M5 3v6m-2-6v4c0 3 4 3 4 0V3M5 10v11M20 3c-4 0-5 7-2 9h2V3Zm0 9v9"/><circle cx="12" cy="12" r="4"/></>,
 convenience:<><path d="m4 9 4-6m12 6-4-6M2 9h20l-3 11H5L2 9Zm6 3 1 5m7-5-1 5m-3-5v5"/></>,
 hardware:<><path d="m14 6-3-3 4-1 4 4-1 4-3-3-4 4M10 14l-6 7-2-2 7-6M3 3l4 1 14 15-2 2L5 7 3 3Z"/></>,
 services:<><rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V4h8v3M3 12c5 3 13 3 18 0M10 13v3h4v-3"/></>,
 ride:<><path d="m4 9 2-5h12l2 5M3 10h18v8H3v-8Zm2 8v3m14-3v3M7 14h1m8 0h1M9 4V2h6v2"/></>,
 auction:<><path d="m13 3 8 8-3 3-8-8 3-3Zm-3 3-4 4 8 8 4-4M10 14l-7 7m9 0h9"/></>,
 delivery:<><path d="M2 5h12v12H2V5Zm12 5h4l4 4v3h-8V10Z"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M18 10v4h4"/></>,
};
export default function HubIcon({kind}){return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{paths[kind]||paths.marketplace}</svg>;}

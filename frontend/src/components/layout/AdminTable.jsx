import React, {Children, isValidElement, cloneElement} from 'react';

// Keep one native table and its original form controls. Add visible labels for the
// stacked layout from the actual column headers, so mobile and desktop cannot drift.
const elements=children=>Children.toArray(children).filter(isValidElement);
export default function AdminTable({children,className='',...props}) {
 const groups=elements(children);
 const heading=groups.find(group=>group.type==='thead');
 const header=elements(heading?.props.children).find(row=>row.type==='tr');
 const columns=elements(header?.props.children);
 const labels=columns.map(cell=>cell.props['data-label']||cell.props.children);
 const simple=!!header&&columns.length>0&&labels.every(label=>typeof label==='string'||typeof label==='number');
 return <table {...props} role="table" className={`${className} tt-admin-table${simple?' tt-admin-card-table':''}`}>
  {Children.map(children,group=>{
   if(!isValidElement(group)||!['thead','tbody','tfoot'].includes(group.type))return group;
   return cloneElement(group,{role:'rowgroup'},Children.map(group.props.children,row=>{
    if(!isValidElement(row)||row.type!=='tr')return row;
    let column=0;
    return cloneElement(row,{role:'row'},Children.map(row.props.children,cell=>{
     if(!isValidElement(cell)||!['td','th'].includes(cell.type))return cell;
     const index=column;column+=Number(cell.props.colSpan||1);
     const headingCell=group.type==='thead';
     return cloneElement(cell,{role:headingCell?'columnheader':cell.type==='th'?'rowheader':'cell',...(headingCell?{scope:cell.props.scope||'col',...(cell.props['data-label']?{'aria-label':cell.props['data-label']}: {})}:simple?{'data-label':labels[index]}:{})});
    }));
   }));
  })}
 </table>;
}

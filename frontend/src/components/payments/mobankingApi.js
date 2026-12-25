export const bankPath=(scope,id)=>`/api/v2/payment/mobanking/${scope}/${id}`;
export async function bankRequest(scope,id,action='',body,method){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);
 try{
  const r=await fetch(bankPath(scope,id)+action,{signal:controller.signal,method:method||(body?'POST':'GET'),credentials:'include',cache:'no-store',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(data.message||'Could not update this payment. Check the order before transferring again.');
  return data;
 }catch(e){if(e.name==='AbortError')throw Error('The connection timed out. Reopen your order to check the saved submission. Do not send another transfer.');throw e;}
 finally{clearTimeout(timer);}
}

export async function compressBankReceipt(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('Choose a JPEG, PNG or WebP screenshot under 10 MB.');
 const objectUrl=URL.createObjectURL(file);
 try{
  const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('This image could not be read. Choose a JPEG or PNG screenshot.'));img.src=objectUrl;});
  if(!image.width||!image.height||image.width*image.height>60000000)throw Error('Choose a smaller screenshot of the transfer confirmation.');
  const scale=Math.min(1,1600/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
  const context=canvas.getContext('2d');if(!context)throw Error('Your browser could not prepare the screenshot. Try another browser.');
  context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.9,.8,.7,.55,.4]){const result=canvas.toDataURL('image/jpeg',quality);if(result.split(',')[1].length*3/4<=450*1024)return result;}
  throw Error('Crop the image to show only the transfer confirmation, then try again.');
 }finally{URL.revokeObjectURL(objectUrl);}
}
export function uploadKey(){return window.crypto?.randomUUID?.()||`receipt-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;}

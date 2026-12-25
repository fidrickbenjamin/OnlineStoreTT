const KEY='tt:welcome:seen:v2';
let memorySeen=false;
export function hasSeenWelcome(){
 try{return window.sessionStorage.getItem(KEY)==='true'||memorySeen;}catch{return memorySeen;}
}
export function rememberWelcome(){
 memorySeen=true;
 try{window.sessionStorage.setItem(KEY,'true');}catch{/* Browsing must work when storage is unavailable. */}
}
export function shouldWelcome(location,autoOpen=true){
 return Boolean(autoOpen&&location.pathname==='/'&&!location.search&&!location.hash&&!hasSeenWelcome());
}

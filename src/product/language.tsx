import {useSyncExternalStore} from 'react'

const key='vision.language.v1'
function setLanguage(lang:string){
  document.documentElement.lang=lang
  document.documentElement.dir=lang==='ar'?'rtl':'ltr'
}
try{setLanguage(localStorage.getItem(key)==='ar'?'ar':'en')}catch{setLanguage('en')}
const subscribe=(update:()=>void)=>{
  window.addEventListener('vision-language',update)
  return ()=>window.removeEventListener('vision-language',update)
}
export const arabic=()=>document.documentElement.lang==='ar'
export const useLanguage=()=>useSyncExternalStore(subscribe,arabic)
export const t=(en:string,ar:string)=>arabic()?ar:en
export function Language(){
  const ar=useLanguage()
  return <button type="button" className="os-language" lang={ar?'en':'ar'} onClick={()=>{
    const next=ar?'en':'ar'
    setLanguage(next)
    try{localStorage.setItem(key,next)}catch{ /* session only */ }
    window.dispatchEvent(new Event('vision-language'))
  }}>{ar?'English':'العربية'}</button>
}

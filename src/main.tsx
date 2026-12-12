import { createRoot } from 'react-dom/client'
import { lazy,Suspense } from 'react'
import './app/base.css'

const customer=(import.meta.env.PROD||import.meta.env.MODE==='employee')&&!new URLSearchParams(location.search).has('classic')
const App=lazy(customer?()=>import('./product/CustomerApp').then(module=>({default:module.CustomerApp})):
  ()=>import('./app/Studio').then(module=>({default:module.Studio})))
createRoot(document.getElementById('root')!).render(<Suspense fallback={<div className="scene-recovery" role="status">Opening VISION…</div>}><App/></Suspense>)

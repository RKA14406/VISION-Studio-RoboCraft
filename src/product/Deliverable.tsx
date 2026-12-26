import {useEffect,useState} from 'react'
import {executionAPI} from '../app/executionClient'
import type {Artifact} from '../contracts/execution'
import {tr} from '../ui/locale'
import {t} from './language'

function VerifiedPreview({file,url}:{file:Artifact;url:string}){
  const [content,show]=useState<string>()
  const [failed,fail]=useState(false)
  useEffect(()=>{
    const controller=new AbortController()
    let objectURL=''
    async function load(){
      const response=await fetch(url,{signal:controller.signal,cache:'no-store'})
      if(!response.ok)throw Error()
      const bytes=await response.arrayBuffer()
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
      if(bytes.byteLength!==file.sizeBytes||Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==file.digest)throw Error()
      if(controller.signal.aborted)return
      if(file.kind==='report'&&file.mediaType!=='application/pdf')show(new TextDecoder().decode(bytes))
      else{
        objectURL=URL.createObjectURL(new Blob([bytes],{type:file.mediaType}))
        show(objectURL)
      }
    }
    void load().catch(()=>{if(!controller.signal.aborted)fail(true)})
    return ()=>{controller.abort();if(objectURL)URL.revokeObjectURL(objectURL)}
  },[url,file.mediaType,file.digest,file.sizeBytes,file.kind])
  if(failed)return <p role="alert">{t('File unavailable or verification failed.','الملف غير متاح أو فشل التحقق.')}</p>
  if(content===undefined)return <p role="status">{t('Verifying file…','جارٍ التحقق من الملف…')}</p>
  return <>
    <p>{t('Verified bytes','تم التحقق من البايتات')} · {file.sizeBytes}</p>
    <code dir="ltr">SHA-256 {file.digest}</code>
    {file.mediaType==='application/pdf'?<iframe title={file.name} src={content}/>:file.kind==='report'?<pre dir="auto">{content}</pre>:file.kind==='poster'?<img alt={file.name} src={content}/>:<video controls src={content}/>}
  </>
}

export function Deliverable({file,owner}:{file:Artifact;owner?:string}){
  const [preview,setPreview]=useState(false)
  const url=executionAPI.artifact(file.artifactId)
  return <li className="os-file">
    {owner&&<small>{owner} · {file.taskId.slice(0,8)} · {file.mediaType.split(';')[0]}</small>}
    <a href={url} download={file.name}>{tr('Download ')}<bdi>{file.name}</bdi></a>
    <details onToggle={event=>setPreview(event.currentTarget.open)}>
      <summary>{t('Preview and verify','معاينة وتحقق')}</summary>
      {preview&&<VerifiedPreview file={file} url={url}/>}
    </details>
  </li>
}

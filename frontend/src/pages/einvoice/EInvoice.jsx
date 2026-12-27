import {useEffect,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import {useCompany} from '../../context/CompanyContext'
import {api} from '../../api/client'
import {invoicesApi} from '../../api/invoices'
import {RequireActiveCompany} from '../../components/ui/Primitives'
import {prepare,readResult} from './portal'

const modes={invoice:'E-Invoice',road:'E-Way Bill',both:'E-Invoice + E-Way Bill'}
const field='block w-full mt-1 border rounded-lg bg-white p-2 text-sm font-normal'
const card='bg-white border rounded-2xl p-5 space-y-4'
const cash=x=>'₹'+Number(x).toLocaleString('en-IN')
export default function EInvoice(){
  const {activeCompany:c}=useCompany()
  return <RequireActiveCompany activeCompanyId={c?.id}>{c&&<Workspace key={c.id} c={c}/>}</RequireActiveCompany>
}
function Workspace({c}){
  const [query,set]=useSearchParams(), id=query.get('sale')
  const [list,rows]=useState(null), [error,fail]=useState(''), [search,type]=useState('')
  const [rev,reload]=useState(0)
  useEffect(()=>{
    let live=true
    fail('')
    api.get('/einvoice/workspace').then(data=>{if(live)rows(data)}).catch(e=>{if(live)fail(e.message)})
    return ()=>{live=false}
  },[rev])
  if(error)return <div role="alert">{error} <button className="btn-secondary" onClick={()=>reload(rev+1)}>Retry</button></div>
  if(!list)return <p>Loading sales…</p>
  const row=list.find(x=>x.id===id)
  const filtered=list.filter(x=>[x.number,x.party,x.gstin].join(' ').toLowerCase().includes(search.toLowerCase()))
  return <div className="space-y-4 text-sm text-slate-700">
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <div><b className="text-lg">{c.legal_name}</b><p>Prepare a file here. Official numbers are issued on the portal.</p></div>
      <Link className="btn-primary" to="/invoices/new">New sales invoice</Link>
    </div>
    {id&&!row&&<p role="alert">This sale is unavailable. Check your company and invoice status.</p>}
    {row?<><button className="btn-secondary" onClick={()=>set({})}>← All active sales</button>
      <Editor key={row.id} {...{row,c}} refresh={()=>reload(x=>x+1)}/></>:
    <section className={card}>
      <div className="flex justify-between items-center gap-2 flex-wrap"><b>Active sales ({list.length})</b>
        <input className="border rounded-lg p-2 w-72 max-w-full" aria-label="Search sales" placeholder="Invoice, customer or GSTIN" value={search} onChange={e=>type(e.target.value)}/></div>
      {!list.length?<p>No active sales yet. Issue a sales invoice first. Drafts, purchases and cancelled bills are excluded.</p>:!filtered.length?<p>No matching sales. Try a different search.</p>:filtered.map(x=>
        <div key={x.id} className="flex flex-wrap items-center gap-3 border-t pt-4">
          <div className="flex-1 min-w-48"><Link className="font-semibold text-purple-900" to={'/invoices/'+x.id}>{x.number}</Link> · {x.date}
            <p>{x.party} · {cash(x.amount)}</p>
            <small>{x.gstin||'No buyer GSTIN • E-Invoice unavailable'} {x.number.length>16?' • Number exceeds 16 characters':''} {x.irn?' • IRN imported':''} {x.ewb?' • EWB '+x.ewb:''}</small></div>
          <button className="btn-secondary" onClick={()=>set({sale:x.id,mode:'invoice'})}>{x.irn?'View E-Invoice':'Create E-Invoice'}</button>
          <button className="btn-secondary" onClick={()=>set({sale:x.id,mode:'road'})}>{x.ewb?'View E-Way Bill':'Create E-Way Bill'}</button>
        </div>)}
    </section>}
  </div>
}
function Editor({row,c,refresh}){
  const [params]=useSearchParams()
  const [mode,choose]=useState(params.get('mode')==='road'?'road':'invoice')
  const [i,load]=useState(null),[f,fill]=useState({}),[msg,say]=useState(''),[busy,wait]=useState(false)
  const [qr,code]=useState(''),[ewb,num]=useState(''),[confirm,tick]=useState(false)
  useEffect(()=>{
    let live=true
    invoicesApi.get(row.id).then(x=>{
      if(!live)return
      if(x.company_id!==c.id)throw Error('Company changed. Reload this page.')
      fill({from:[c.address_line1,c.address_line2].filter(Boolean).join(', '),city:c.city||'',pin:c.pincode||'',to:x.party_address||'',dest:'',zip:'',vehicle:'',km:'',trans:''})
      load(x)
    }).catch(e=>{if(live)say(e.message)})
    return ()=>{live=false}
  },[row.id,c.id])
  if(!i)return <p>{msg||'Loading invoice…'}</p>
  const input=(key,name,max=100)=><label className="font-medium" key={key}>{name}<input className={field} maxLength={max} value={f[key]} onChange={e=>fill({...f,[key]:e.target.value})}/></label>
  let problem='',data
  try{data=prepare(i,c,f,mode)}catch(e){problem=e.message}
  function download(){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    a.download=mode+'-'+row.number.replaceAll('/','-')+'.json'
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
  }
  async function read(file){
    tick(false);code('');num('');say('')
    if(!file)return
    wait(true)
    try{
      if(file.size>2000000)throw Error('Choose a single response under 2 MB.')
      const res=readResult(await file.text())
      code(res.qr);num(row.ewb?'':res.ewb);say('QR loaded. Check the original portal record before saving.')
    }catch(e){say(e.message)}finally{wait(false)}
  }
  async function save(){
    wait(true);say('')
    try{
      await api.post('/einvoice/'+row.id+'/portal',{invoice_number:row.number,qr:qr||null,ewb:ewb||null,confirmed:confirm})
      code('');num('');tick(false);say('Reference saved. Open the invoice to print or download.');refresh()
    }catch(e){say(e.message)}finally{wait(false)}
  }
  const locked=(mode!=='road'&&row.irn)||(mode!=='invoice'&&row.ewb)
  return <>
    <section className={card}>
      <div><Link className="font-bold text-purple-900" to={'/invoices/'+row.id}>{row.number} ↗</Link> · {row.party} · {cash(row.amount)}
        {row.irn&&<p className="break-all">Imported IRN · {row.irn}</p>}{row.ewb&&<p>Recorded EWB · {row.ewb}</p>}</div>
      <div className="flex flex-wrap gap-2">{Object.entries(modes).map(([k,v])=><button key={k} aria-pressed={mode===k} className={mode===k?'btn-primary':'btn-secondary'} onClick={()=>choose(k)}>{v}</button>)}</div>
      {locked?<p>A reference is already linked. Check its status on the portal before taking further action.</p>:mode==='road'&&row.irn?<p>Use the originating IRP’s e-way bill by IRN option. Provide transport details there and record the issued number below.</p>:<>
      <b className="block">1. Prepare {modes[mode]}</b>
      <p>Regular domestic sales only. Dispatch and delivery must match the billing addresses. For an IRN-required sale use the combined option or request the e-way bill against the existing IRN on the portal.</p>
      <div className="grid sm:grid-cols-3 gap-3">{input('from','Dispatch address')}{input('city','From city',50)}{input('pin','From PIN',6)}
      {input('to','Delivery address')}{input('dest','To city',50)}{input('zip','To PIN',6)}
      {mode!=='invoice'&&<>{input('vehicle','Road vehicle number',15)}{input('km','Distance in km',4)}{input('trans','Transporter ID (optional)',15)}</>}</div>
      {problem?<p role="alert" className="text-amber-800">{problem}</p>:<><details><summary>Review JSON before uploading</summary><pre className="overflow-auto max-h-56">{JSON.stringify(data,null,2)}</pre></details>
      <button className="btn-primary" onClick={download}>Download JSON</button></>}
      </>}
      <p>2. Validate and submit on the official portal. Downloading a file does not register the document.</p>
      <div className="flex gap-4 text-purple-900 font-semibold"><a href="https://einvoice1.gst.gov.in/" target="_blank" rel="noreferrer">E-Invoice portal ↗</a><a href="https://ewaybillgst.gov.in/" target="_blank" rel="noreferrer">E-Way Bill portal ↗</a></div>
    </section>
    <section className={card}>
      <b>3. Record the official result</b>
      <p>Use the single IRP response containing SignedQRCode, or enter the issued e-way bill number. Signature and live status are not verified here.</p>
      <div className="grid sm:grid-cols-2 gap-4">
        {!row.irn&&<label>IRP response JSON<input className={field} disabled={busy} type="file" accept=".json" onChange={e=>read(e.target.files[0])}/></label>}
        {!row.ewb&&<label>E-Way Bill number<input className={field} disabled={busy} value={ewb} placeholder="12 digits" inputMode="numeric" maxLength={12} onChange={e=>{num(e.target.value.trim());tick(false)}}/></label>}
      </div>
      {(!row.irn||!row.ewb)&&<><label className="block"><input type="checkbox" disabled={busy} checked={confirm} onChange={e=>tick(e.target.checked)}/> I verified the result on the portal for {row.number}.</label>
      <button className="btn-primary disabled:opacity-50" disabled={busy||!confirm||(!qr&&!ewb)||!!(ewb&&!/^[1-9]\d{11}$/.test(ewb))} onClick={save}>Save portal result</button></>}
      <p role="status">{msg}</p>
    </section>
  </>
}

import {useEffect,useMemo,useRef,useState} from 'react'
import {CalendarDays,ChevronDown,Download,ArrowRight} from 'lucide-react'
import {Link} from 'react-router-dom'
import {money,today} from './shared'
import {period} from './Analysis'
import {compareRange,isoDay,series} from './trend'
import Exports from './Exports'
import './trend.css'

const fmt=n=>money(n).replace(/\.00$/,'')
const dateText=(s,options)=>new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',...options})
const month=s=>dateText(s,{month:'short',year:'numeric'})
const report=([a,z],side='')=>'/insights?start='+a+'&end='+z+(side?'&side='+side:'')
const names=['Sales','Purchases']
function Graph({data}){
 const {points,start,end,peak}=data
 const [cursor,move]=useState(null)
 const span=end-start, x=d=>span?100*(d-start)/span:50
 const y=v=>100-100*v/(peak||100)
 const ticks=Array.from({length:Math.min(span+1,6)},(_,i)=>start+Math.round(span*i/Math.min(span||1,5)))
 const hit=cursor===null?null:points.findLast(p=>p.day<=cursor)
 const label=d=>dateText(isoDay(d),{day:'numeric',month:'short',...(span>365?{year:'2-digit'}:{})})
 const position=e=>{
  const rect=e.currentTarget.getBoundingClientRect()
  move(start+Math.round(span*Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width))))
 }
 return <div className="vwGraph" tabIndex={0} role="slider" aria-label="Daily cumulative invoices in rupees"
 aria-valuemin={0} aria-valuemax={span} aria-valuenow={(cursor??end)-start}
 aria-valuetext={label(cursor??end)+' '+names.map((s,i)=>s+' '+fmt((hit??points.at(-1)).value[i]/100)).join(', ')}
 onPointerMove={position} onPointerDown={position} onPointerLeave={()=>move(null)}
 onFocus={()=>move(d=>d??end)} onBlur={()=>move(null)} onKeyDown={e=>{
 const d=cursor??end
 const keys={ArrowRight:Math.min(end,d+1),ArrowLeft:Math.max(start,d-1),Home:start,End:end,Escape:null}
 if(Object.hasOwn(keys,e.key)){e.preventDefault();move(keys[e.key])}
 }}>
 {[1,.5,0].map(r=><div className="vwGuide" key={r} style={{top:(1-r)*100+'%'}}><span>{peak?fmt(Math.round(peak*r)/100):r?'':'₹0'}</span></div>)}
 <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
 <defs><linearGradient id="vwWash" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#b45eec" stopOpacity=".25"/><stop offset="1" stopColor="#b45eec" stopOpacity=".02"/></linearGradient></defs>
 {names.map((title,i)=>{
 const path='M0 100 '+points.slice(1).map(p=>'H'+x(p.day)+'V'+y(p.value[i])).join(' ')+' H100'
 return <g key={title}>
 {!i&&<path d={path+' V100 H0 Z'} fill="url(#vwWash)"/>}
 <path d={path} fill="none" stroke={i?'#b87de0':'#7513aa'} strokeWidth={i?2:3} strokeDasharray={i?'5 5':undefined} strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
 </g>})}</svg>
 {points.length<=14&&points.map((p,j)=>j>0&&names.map((s,i)=>p.value[i]!==points[j-1].value[i]&&<i key={j+s} style={{left:x(p.day)+'%',top:y(p.value[i])+'%',borderColor:i?'#b87de0':'#7513aa'}}/>))}
 {ticks.map((d,i)=><span className="vwTick" key={d} style={{left:x(d)+'%',transform:span&&i===ticks.length-1?'translateX(-100%)':span&&!i?'none':'translateX(-50%)'}}>{label(d)}</span>)}
 {!peak&&<div className="vwZero">No invoices in this period</div>}
 {hit&&<div className="vwCursor" style={{left:x(cursor)+'%'}}><div role="tooltip" style={x(cursor)>50?{right:5}:{left:5}}><b>{label(cursor)}</b>{names.map((n,i)=><div key={n}>{n} {fmt(hit.value[i]/100)}</div>)}</div></div>}
 </div>
}
export function Trends({b}){
 const [mode,setMode]=useState('Month'),[dates,setDates]=useState(()=>period('Month'))
 const [draft,edit]=useState(dates),[menu,show]=useState(''),root=useRef()
 const now=today(),prior=compareRange(mode,dates)
 const data=useMemo(()=>series(b.invoices,dates,prior,now),[b.invoices,mode,...dates,now])
 useEffect(()=>{
  const close=e=>{if(e.key==='Escape'||(e.type==='pointerdown'&&!root.current?.contains(e.target)))show('')}
  document.addEventListener('pointerdown',close);document.addEventListener('keydown',close)
  return ()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close)}
 },[])
 const title=mode==='Month'?month(dates[0]):mode==='Year'?dates[0].slice(0,4):mode==='Quarter'?'Q'+Math.ceil(+dates[0].slice(5,7)/3)+' '+dates[0].slice(0,4):'Custom'
 return <div className="vwTrend">
 <div ref={root} className="vwControls">
 <button aria-label="Comparison period" aria-expanded={menu==='dates'} onClick={()=>{edit(dates);show(menu==='dates'?'':'dates')}}><CalendarDays size={15}/>{title}<ChevronDown size={14}/></button>
 <button aria-label="Export comparison" title="Export" aria-expanded={menu==='export'} onClick={()=>show(menu==='export'?'':'export')}><Download size={16}/></button>
 {menu==='dates'&&<div className="vwPicker">
 <div className="rangeTabs">{['Month','Quarter','Year','Custom'].map(m=><button key={m} aria-pressed={mode===m} onClick={()=>{if(m==='Custom'){show('custom');return}setDates(period(m));setMode(m);show('')}}>{m}</button>)}</div>
 <p>{dates.join(' – ')}</p><p>Previous · {prior.join(' – ')}</p>
 </div>}
 {menu==='custom'&&<form className="vwPicker" onSubmit={e=>{e.preventDefault();if(compareRange('Custom',draft)){setMode('Custom');setDates(draft);show('')}}}>
 {draft.map((v,i)=><label key={i}>{i?'Through':'From'}<input type="date" required value={v} onChange={e=>edit(draft.map((a,j)=>i===j?e.target.value:a))}/></label>)}
 {!compareRange('Custom',draft)&&<p role="alert">Choose a valid date range.</p>}
 <button className="btn-primary" disabled={!compareRange('Custom',draft)}>Apply</button></form>}
 {menu==='export'&&<div className="vwPicker"><Exports title="Comparison" columns={['Direction',dates.join(' to '),prior.join(' to '),'Change']} rows={data.rows}/></div>}
 </div>
 <div className="vwTotals">{data.rows.map(([side,n],i)=><Link key={side} to={report(dates,side)} title={dates.join(' – ')}>{names[i]} <b>{fmt(n)}</b></Link>)}<span>Cumulative · Incl. tax</span></div>
 <Graph key={dates.join()} data={data}/>
 <div className="vwFoot">{data.rows.map(([side,n,m,d],i)=><Link key={side} to={report(prior,side)} title={prior.join(' – ')+' · '+fmt(m)}>{names[i]} <b style={{color:d>0?'#087750':d<0?'#ac3d4e':'#766d7c'}}>{d?(d>0?'↑ ':'↓ ')+fmt(Math.abs(d)):'unchanged'}</b></Link>)}<span>vs {mode==='Month'?month(prior[0]):'previous period'}</span><Link to={report(dates)}>Explore reports <ArrowRight size={14}/></Link></div>
 </div>
}

import {active,cents,within,previous,period} from './Analysis.js'

export const dayNumber = iso => Date.parse(iso)/86400000
export const isoDay = n => new Date(n*86400000).toISOString().slice(0,10)
export function compareRange(mode, dates) {
  const [start,end]=dates
  if(!start||!end||start>end||start<'1000-01-01'||end>'9999-12-31')return null
  const before=mode==='Custom'?previous(start,end):period(mode,-1,new Date(start+'T12:00:00'))
  return before[0].length===10 && before[0]>='0100-01-01'?before:null
}

// Store one cumulative step per transaction day, including both directions.
export function series(invoices,dates,prior,today){
  const daily=new Map(), old=[0,0]
  for(const bill of invoices){
    const i=['sales','purchase'].indexOf(bill.direction)
    if(i<0||!active(bill))continue
    const date=bill.invoice_date, amount=cents(bill.grand_total)
    if(within(date,...prior))old[i]+=amount
    if(!within(date,...dates))continue
    if(!daily.has(date))daily.set(date,[0,0])
    daily.get(date)[i]+=amount
  }
  const now=[0,0],start=dayNumber(dates[0])
  const points=[{day:start,value:[0,0]}]
  for(const date of [...daily.keys()].sort()){
    const amounts=daily.get(date)
    now[0]+=amounts[0]
    now[1]+=amounts[1]
    points.push({day:dayNumber(date),value:[...now]})
  }
  const last=points.at(-1).day
  const end=within(today,...dates)?Math.max(last,dayNumber(today)):dayNumber(dates[1])
  const rows=['sales','purchase'].map((s,i)=>[s,now[i]/100,old[i]/100,(now[i]-old[i])/100])
  return {start,end,points,rows,peak:Math.max(...now)}
}

import Skeleton from "../components/ui/Skeleton";
import { useEffect, useState } from 'react'
import { History } from 'lucide-react'
import { Link } from 'react-router-dom'
import { auditApi } from '../api/modules'
import { Card } from './ui/Primitives'

export default function RecentActivity({ companyId }) {
  const [events, setEvents] = useState(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!companyId) return
    let current = true
    auditApi.logs(5).then(rows => current && setEvents(rows)).catch(() => current && setError(true))
    return () => { current = false }
  }, [companyId])
  if (!companyId) return null
  return <Card>
    <div className="flex flex-wrap items-center justify-between gap-2 pr-7">
      <h2 className="flex items-center gap-2 font-semibold"><History size={19} className="text-brand-700"/>Recent activity</h2>
      <Link className="text-sm font-medium text-brand-700" to="/audit">View audit log →</Link>
    </div>
    <div className="mt-3 divide-y text-sm">
      {error ? <p>Could not load activity.</p> : !events ? <Skeleton variant="panel" /> : !events.length ?
        <p>No activity yet. <Link className="text-brand-700" to="/invoices/new">Create an invoice</Link></p> :
        events.map(event => <div key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="capitalize">{event.action.replace(/[._:-]+/g,' ').toLowerCase()}
            {!event.action.toLowerCase().includes(event.entity_type?.toLowerCase()) && ' · ' + (event.entity_type || '').replaceAll('_',' ')}</span>
          <time className="text-xs text-slate-500" dateTime={event.created_at}>{new Date(event.created_at).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}</time>
        </div>)}
    </div>
  </Card>
}

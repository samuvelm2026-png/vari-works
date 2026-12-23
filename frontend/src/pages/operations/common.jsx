import Skeleton from "../../components/ui/Skeleton";
import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import { Card, ErrorBanner,  } from '../../components/ui/Primitives'

export const monthNow = () => new Date().toLocaleDateString('sv-SE').slice(0, 7)
export const time = (value) => new Date(value).toLocaleString()
export const titles = {
  companies: 'Company directory',
  failures: 'Processing failures',
  compliance: 'GST & compliance',
  activity: 'Admin activity log',
  tickets: 'Support tickets',
  features: 'Feature access',
  usage: 'Usage dashboard',
}

export function useResource(path, companyKey = '') {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState({
    key: '',
    source: '',
    data: null,
    error: '',
  })
  const key = path + '|' + companyKey + '|' + version
  useEffect(() => {
    let current = true
    if (path)
      api
        .get(path, { useCompany: !!companyKey })
        .then((data) => {
          if (current)
            setResult({ key, source: path + '|' + companyKey, data, error: '' })
        })
        .catch((err) => {
          if (current) setResult({ key, data: null, error: err.message })
        })
    return () => {
      current = false
    }
  }, [path, key, companyKey])
  return {
    data: result.source === path + '|' + companyKey ? result.data : null,
    error: result.key === key ? result.error : '',
    reload: () => setVersion((v) => v + 1),
  }
}

export function useAction(reload) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function run(fn, message) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await fn()
      setNotice(result?.message || message || 'Saved')
      reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    run,
    feedback: (
      <>
        <ErrorBanner message={error} />
        {notice && (
          <p
            role="status"
            className="mb-4 rounded-lg bg-brand-50 p-3 text-sm text-brand-800"
          >
            {notice}
          </p>
        )}
      </>
    ),
  }
}

export function Resource({ resource, children }) {
  if (resource.error)
    return (
      <>
        <ErrorBanner message={resource.error} />
        <button className="btn-secondary" onClick={resource.reload}>
          Retry
        </button>
      </>
    )
  if (resource.data === null) return <Skeleton variant="list" />
  return children(resource.data)
}

export { default as Search } from '../../components/ui/SearchField'

export function Grid({ columns, rows, empty = 'No matching records' }) {
  return (
    <div className="overflow-x-auto">
      <table className="data-table w-full text-left text-sm">
        <thead className="bg-brand-50 text-brand-900">
          <tr>
            {columns.map((c) => (
              <th key={c} className="px-3 py-3">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([id, ...cells]) => (
            <tr key={id} className="border-b">
              {cells.map((v, i) => (
                <td className="px-3 py-3 align-top" key={i}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <p className="p-6 text-center text-sm text-slate-500">{empty}</p>
      )}
    </div>
  )
}

export function Period({ value, onChange }) {
  return (
    <label className="label">
      Month
      <input
        type="month"
        className="input mt-1"
        value={value}
        min="2000-01"
        max="2099-12"
        onChange={(e) => e.target.value && onChange(e.target.value)}
      />
    </label>
  )
}

export function Stats({ items }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
      {items.map(([name, n]) => (
        <Card key={name}>
          <p className="text-xs font-semibold text-brand-700">{name}</p>
          <strong className="mt-1 block text-2xl">{n}</strong>
        </Card>
      ))}
    </div>
  )
}

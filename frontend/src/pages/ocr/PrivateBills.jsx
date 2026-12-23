import { useState, useEffect } from 'react'
import { api, apiRequest } from '../../api/client'
import { Card, ErrorBanner } from '../../components/ui/Primitives'

export async function downloadBill(path) {
  const res = await apiRequest(path, { raw: true })
  const blob = await res.blob()
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download =
    'bill-' +
    path.split('/').pop() +
    (blob.type === 'image/png' ? '.png' : '.jpg')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export function BillHistory({ updated }) {
  const [items, setItems] = useState([])
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    api
      .get('/ocr/bills')
      .then((list) => {
        if (active) setItems(list)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [updated])
  return (
    <Card>
      <h2 className="font-semibold">Recent original bills</h2>
      <ErrorBanner message={error} />
      {items.length === 0 && !error && (
        <p className="text-sm">No saved bills</p>
      )}
      {items.map((b) => (
        <div
          className="flex items-center justify-between gap-2 border-b py-2"
          key={b.id}
        >
          <span className="break-all">{b.filename}</span>
          <button
            className="btn-secondary"
            onClick={() =>
              downloadBill('/ocr/bills/' + b.id).catch((e) =>
                setError(e.message),
              )
            }
          >
            Download
          </button>
        </div>
      ))}
    </Card>
  )
}

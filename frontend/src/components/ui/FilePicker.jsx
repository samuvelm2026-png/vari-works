import { forwardRef, useState } from 'react'
import { Upload } from 'lucide-react'

export default forwardRef(function FilePicker({accept, onChange}, ref) {
  const [filename, setFilename] = useState('')
  return <label className="file-picker">
    <input type="file" ref={ref} accept={accept} className="sr-only"
      onChange={event => {
        setFilename(event.target.files[0]?.name || '')
        onChange?.(event)
      }}/>
    <span className="btn-secondary"><Upload size={16} aria-hidden="true"/>Choose file</span>
    <span className="break-all text-sm" aria-live="polite">{filename}</span>
  </label>
})

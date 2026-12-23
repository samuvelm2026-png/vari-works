import { Search } from 'lucide-react'

export default function SearchField({label = 'Search', placeholder = label, value, onChange}) {
  return <label className="search-field">
    <span>{label}</span>
    <span className="search-control">
      <input type="search" className="input" placeholder={placeholder} value={value}
        onChange={event => onChange(event.target.value)} />
      <Search size={17} aria-hidden="true"/>
    </span>
  </label>
}

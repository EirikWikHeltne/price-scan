export default function SearchField({ value, onChange, placeholder = 'Søk produkt, merke, varenr...', className = '', ...rest }) {
  return (
    <div className={`search-wrap ${className}`}>
      <span className="search-icon" aria-hidden="true"></span>
      <input
        className="search-input"
        type="search"
        aria-label="Søk etter produkt, merke eller varenummer"
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        {...rest}
      />
    </div>
  )
}

// Kolonnehode som sorterer tabellen. En ekte knapp, så den kan brukes med
// tastatur, og aria-sort så skjermlesere sier hvordan tabellen er sortert.
export default function SortHeader({ col, sort, onSort, align, className = '', style, children }) {
  const active = sort.col === col
  return (
    <th
      scope="col"
      className={`${className} ${active ? 'sorted' : ''}`}
      style={style}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      <button type="button" className={`sort-btn ${align === 'right' ? 'sort-btn-right' : ''}`} onClick={() => onSort(col)}>
        {children}
        <span className="sort-icon" aria-hidden="true">{active ? (sort.dir === 'asc' ? '↑' : '↓') : '↕'}</span>
      </button>
    </th>
  )
}

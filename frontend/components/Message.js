// Beskjed i stedet for innhold: tom liste, feil eller manglende valg.
// `action` er { label, onClick } for det brukeren kan gjøre med det.
export default function Message({ title, children, action, error = false, compact = false }) {
  return (
    <div className={`empty ${compact ? 'empty-compact' : ''}`} role={error ? 'alert' : undefined}>
      <div className="empty-text">{title}</div>
      {children && <p className="empty-note">{children}</p>}
      {action && <button type="button" className="tab active" onClick={action.onClick}>{action.label}</button>}
    </div>
  )
}

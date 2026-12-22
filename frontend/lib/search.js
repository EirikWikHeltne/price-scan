// Felles produktsøk: treff på produktnavn, merke eller varenummer.
// Varenummer kan komme som tall fra databasen, derfor String().
export function matchesSearch(row, query) {
  const q = String(query ?? '').trim().toLowerCase()
  if (!q) return true
  return ['produkt', 'merke', 'varenummer'].some(field =>
    String(row?.[field] ?? '').toLowerCase().includes(q)
  )
}

// Søketekst til en ilike-spørring, uten tegnene som har egen betydning i
// PostgREST-filtre. Tom streng når det ikke er noe igjen å søke på.
export function toSearchTerm(value) {
  return String(value ?? '').replace(/[(),.\\*"%_]/g, '').trim()
}

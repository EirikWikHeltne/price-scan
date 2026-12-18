export const KNOWN_RETAILER_STYLES = {
  // Karo-farger som også tåler å stå som tekst på hvitt (mint, peach og
  // lavender er bare flater i Karo-profilen).
  farmasiet:   { label: 'Farmasiet',   color: '#110B36' }, // navy
  boots:       { label: 'Boots',       color: '#561A32' }, // plum
  vitusapotek: { label: 'Vitusapotek', color: '#425135' }, // oliven
  apotek1:     { label: 'Apotek 1',    color: '#64607D' }, // navy, tone 1
}

export const NON_RETAILER_COLS = new Set([
  'id', 'produktid', 'produkt', 'merke', 'varenummer', 'kategori',
  'niva1', 'niva2', 'niva3', 'segment', 'ean', 'produsent',
  'sist_oppdatert', 'laveste_pris', 'hoyeste_pris', 'dato',
  'snitt', 'antall',
])

// Karo grå, plum-, oliven- og grå-toner
export const FALLBACK_COLORS = ['#53565A', '#805365', '#677258', '#7E8083', '#8F8CA1', '#979F90']

export function deriveRetailers(data) {
  if (!data?.length) return []
  const keys = []
  const seen = new Set()
  data.forEach(row => {
    Object.keys(row).forEach(k => {
      if (!NON_RETAILER_COLS.has(k) && !seen.has(k)) {
        const val = row[k]
        if (val !== null && val !== undefined && !isNaN(Number(val))) {
          seen.add(k)
          keys.push(k)
        }
      }
    })
  })
  let colorIdx = 0
  return keys.map(key => ({
    key,
    label: KNOWN_RETAILER_STYLES[key]?.label || (key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' ')),
    color: KNOWN_RETAILER_STYLES[key]?.color || FALLBACK_COLORS[colorIdx++ % FALLBACK_COLORS.length],
  }))
}

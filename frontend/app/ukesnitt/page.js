'use client'
import { useState, useMemo, useDeferredValue } from 'react'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { TableSkeleton } from '@/components/Skeleton'
import { fmt, fmtShort } from '@/lib/format'
import { useLastUpdated } from '@/lib/useLastUpdated'
import { buildWeekly } from '@/lib/ukesnitt'
import { matchesSearch } from '@/lib/search'
import { useJsonRows } from '@/lib/useJsonRows'
import SearchField from '@/components/SearchField'
import Message from '@/components/Message'
import CategoryFilter from '@/components/CategoryFilter'
import ShowMore, { ROW_STEP } from '@/components/ShowMore'
import { ALL, NO_FILTER, matchesLevels, setLevel } from '@/lib/categories'

const WEEK_RANGES = [
  { label: '4 uker', value: 28 },
  { label: '8 uker', value: 56 },
  { label: '12 uker', value: 84 },
  { label: '26 uker', value: 182 },
  { label: 'Alt', value: 0 },
]

export default function UkesnittPage() {

  const [search, setSearch]     = useState('')

  const deferredSearch = useDeferredValue(search)
  const [chosenCat, setCat]     = useState(NO_FILTER)
  const [rowLimit, setRowLimit] = useState(ROW_STEP)
  const [merke, setMerke]       = useState('alle')
  const [chosenChain, setChain] = useState(null)
  const [dager, setDager]       = useState(84)

  const lastUpdated = useLastUpdated()

  // Kategoritreet hentes først, og første kategori velges: ukesnitt for hele
  // produktlisten på én gang er for mye å hente. Feiler dette, hentes alt.
  const { rows: tree, loading: treeLoading } = useJsonRows('/api/produkter')
  const cat = useMemo(() => {
    if (chosenCat.kategori !== ALL) return chosenCat
    const first = [...new Set(tree.map(r => r.kategori).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'nb'))[0]
    return first ? setLevel(NO_FILTER, 'kategori', first) : chosenCat
  }, [chosenCat, tree])

  // Ukesnittene regnes ut i databasen; svaret er én rad per produkt i valgt
  // kategori (og nivå 1, når det er valgt).
  const url = useMemo(() => {
    if (treeLoading) return null
    const params = new URLSearchParams({ dager: String(dager) })
    if (cat.kategori !== ALL) params.set('kategori', cat.kategori)
    if (cat.niva1 !== ALL) params.set('niva1', cat.niva1)
    return `/api/ukesnitt?${params}`
  }, [treeLoading, dager, cat.kategori, cat.niva1])
  const { rows: data, loading, error, retry } = useJsonRows(url)

  const { weeks, rows, retailers } = useMemo(() => buildWeekly(data), [data])

  // Første kjede til en annen er valgt, også når den valgte ikke finnes i svaret.
  const chain = retailers.some(r => r.key === chosenChain) ? chosenChain : retailers[0]?.key ?? null

  // Uten kategoritre (hentingen feilet) brukes produktene i svaret.
  const treeRows = tree.length ? tree : rows

  const brands = useMemo(() => {
    const set = new Set()
    rows.forEach(r => { if (r.merke && matchesLevels(r, cat)) set.add(r.merke) })
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [rows, cat])

  // Valgt merke finnes kanskje ikke i kategorien det byttes til
  const activeMerke = brands.includes(merke) ? merke : 'alle'

  // Rows for the currently selected chain, with the average computed per week.
  const chainRows = useMemo(() => {
    if (!chain) return []
    return rows
      .map(p => {
        const values = {}
        let hasAny = false
        weeks.forEach(w => {
          const v = p.weeks[w.key]?.[chain]
          if (v != null) {
            values[w.key] = v
            hasAny = true
          }
        })
        return { ...p, values, hasAny }
      })
      .filter(p => p.hasAny)
      .filter(p => matchesLevels(p, cat))
      .filter(p => activeMerke === 'alle' || p.merke === activeMerke)
      .filter(p => matchesSearch({ ...p, varenummer: p.vn }, deferredSearch))
      .sort((a, b) => (a.produkt || '').localeCompare(b.produkt || ''))
  }, [rows, weeks, chain, cat, activeMerke, deferredSearch])

  const chainLabel = retailers.find(r => r.key === chain)?.label || ''

  async function downloadExcel() {
    const XLSX = await import('xlsx')
    const out = chainRows.map(p => {
      const obj = {
        Produkt: p.produkt,
        Merke: p.merke,
        Varenummer: p.vn,
        Kategori: p.kategori,
        'Nivå 1': p.niva1 || null,
        'Nivå 2': p.niva2 || null,
      }
      weeks.forEach(w => { obj[`Uke ${w.week} (${w.year})`] = p.values[w.key] ?? null })
      return obj
    })
    const ws = XLSX.utils.json_to_sheet(out)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, `Ukesnitt ${chainLabel}`.slice(0, 31))
    XLSX.writeFile(wb, `karo-ukesnitt-${chain}-${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  return (
    <div className="app">
      <Header active="/ukesnitt" lastUpdated={lastUpdated} />

      <div className="controls">
        <SearchField value={search} onChange={setSearch} />
        <CategoryFilter rows={treeRows} value={cat} onChange={setCat} allowAll={!tree.length} />
        <select
          className="brand-select"
          aria-label="Merke"
          value={activeMerke}
          onChange={e => setMerke(e.target.value)}
        >
          <option value="alle">Alle merker</option>
          {brands.map(b => <option key={b} value={b}>{b}</option>)}
        </select>
        <div className="controls-right">
          <span className="count-badge">{fmtShort(chainRows.length)} produkter</span>
          <button
            className="btn-excel"
            onClick={downloadExcel}
            disabled={!chainRows.length}
          >
            Last ned Excel
          </button>
        </div>
      </div>

      {/* Chain + week-range selectors */}
      <div className="time-filter-bar">
        <span className="time-filter-label">Apotek:</span>
        <div className="filter-tabs">
          {retailers.map(r => (
            <button
              key={r.key}
              aria-pressed={chain === r.key}
              className={`tab ${chain === r.key ? 'active' : ''}`}
              onClick={() => setChain(r.key)}
            >
              <span className="retailer-dot" style={{ background: r.color, marginRight: '0.4rem' }}></span>
              {r.label}
            </button>
          ))}
        </div>
        <div className="filter-tabs" style={{ marginLeft: 'auto' }}>
          {WEEK_RANGES.map(w => (
            <button
              key={w.value}
              aria-pressed={dager === w.value}
              className={`tab ${dager === w.value ? 'active' : ''}`}
              onClick={() => setDager(w.value)}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      <div className="table-wrap" style={{ overflowX: 'auto' }}>
        {loading ? (
          <TableSkeleton cols={9} label="Henter ukesnitt..." />
        ) : error ? (
          <Message error title={error} action={{ label: 'Prøv igjen', onClick: retry }} />
        ) : chainRows.length === 0 || weeks.length === 0 ? (
          <Message title={`Ingen priser for ${chainLabel || 'valgt apotek'} i perioden`}>Prøv en lengre periode eller et annet apotek.</Message>
        ) : (
          <table className="ukesnitt-table">
            <thead>
              <tr>
                <th className="ukesnitt-prodcol">Produkt</th>
                {weeks.map(w => (
                  <th key={w.key} style={{ textAlign: 'right' }} title={`Uke starter ${w.monday}`}>
                    <div className="ukesnitt-weekhead">
                      <span className="ukesnitt-weeknum">Uke {w.week}</span>
                      <span className="ukesnitt-weekyear">{w.year}</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chainRows.slice(0, rowLimit).map(p => (
                <tr key={p.vn}>
                  <td className="td-product ukesnitt-prodcol">
                    <div className="product-name">{p.produkt}</div>
                    <div className="product-brand">{p.merke}</div>
                    <div className="product-vn">{p.vn}</div>
                  </td>
                  {weeks.map((w, i) => {
                    const val = p.values[w.key]
                    // Compare against the next older week that has a value.
                    let delta = null
                    for (let j = i + 1; j < weeks.length; j++) {
                      const prev = p.values[weeks[j].key]
                      if (prev != null && val != null) { delta = val - prev; break }
                      if (prev != null) break
                    }
                    return (
                      <td key={w.key} className="td-price" data-label={`Uke ${w.week}`}>
                        {val == null ? (
                          <span className="price-null">—</span>
                        ) : (
                          <span className="ukesnitt-cell">
                            <span className="price-val">{fmt(val)}</span>
                            {delta != null && delta !== 0 && (
                              <span className={`ukesnitt-delta ${delta < 0 ? 'down' : 'up'}`}>
                                {delta < 0 ? '▼' : '▲'} {fmt(Math.abs(delta))}
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && !error && weeks.length > 0 && (
          <ShowMore
            shown={Math.min(rowLimit, chainRows.length)}
            total={chainRows.length}
            onMore={() => setRowLimit(n => n + ROW_STEP)}
            onAll={() => setRowLimit(Infinity)}
          />
        )}
      </div>

      <Footer left="Karo Healthcare Norway" />
    </div>
  )
}

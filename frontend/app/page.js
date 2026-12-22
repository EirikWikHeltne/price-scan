'use client'
import { useState, useMemo, useDeferredValue } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { TableSkeleton, ChartSkeleton } from '@/components/Skeleton'
import { deriveRetailers } from '@/lib/retailers'
import { fmt, fmtShort } from '@/lib/format'
import CategoryFilter from '@/components/CategoryFilter'
import ShowMore, { ROW_STEP } from '@/components/ShowMore'
import { ALL, CAT_CLASS, NO_FILTER, matchesLevels, categoryPath } from '@/lib/categories'
import { useLastUpdated } from '@/lib/useLastUpdated'
import { matchesSearch } from '@/lib/search'
import { compareValues } from '@/lib/sort'
import { priceOutliers } from '@/lib/outliers'
import { useSort } from '@/lib/useSort'
import { useUrlFilters } from '@/lib/useUrlFilters'
import SortHeader from '@/components/SortHeader'
import OutlierMark from '@/components/OutlierMark'
import { useJsonRows } from '@/lib/useJsonRows'
import SearchField from '@/components/SearchField'
import Message from '@/components/Message'

const HomeCharts = dynamic(() => import('@/components/HomeCharts'), {
  ssr: false,
  loading: () => <ChartSkeleton />,
})

// Filtrene som ligger i adressen, slik at en filtrert tabell kan deles
const FILTERS = { q: '', ...NO_FILTER, merke: ALL }

export default function Page() {
  const { rows: data, loading, error, retry } = useJsonRows('/api/priser')
  const [filters, setFilters]   = useUrlFilters(FILTERS)
  const { q: search, merke }    = filters
  const [rowLimit, setRowLimit] = useState(ROW_STEP)
  const [sort, onSort]          = useSort('merke')
  const [showGraphs, setShowGraphs]     = useState(false)
  const [onlyOutliers, setOnlyOutliers] = useState(false)

  const lastUpdated = useLastUpdated(data)

  // Hele pristabellen er liten nok til å hentes én gang; kategori og søk
  // filtreres lokalt slik at bytte av fane og skriving i søkefeltet er
  // umiddelbart, uten nytt serverkall og spinner.

  const deferredSearch = useDeferredValue(search)

  const retailers = useMemo(() => deriveRetailers(data), [data])

  // Rader etter kategori + søk (det serveren tidligere filtrerte på)
  const filtered = useMemo(() => {
    let d = data
    d = d.filter(r => matchesLevels(r, filters))
    if (deferredSearch.trim()) d = d.filter(r => matchesSearch(r, deferredSearch))
    return d
  }, [data, filters, deferredSearch])

  const brands = useMemo(() => {
    if (!filtered.length) return []
    return [...new Set(filtered.map(r => r.merke).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  }, [filtered])

  // Valgt merke kan forsvinne fra listen når kategori eller søk endres. Da skal
  // filteret ikke lenger gjelde, ellers blir tabellen tom mens nedtrekkslisten
  // viser «Alle merker».
  const activeMerke = brands.includes(merke) ? merke : 'alle'

  const inBrand = useMemo(
    () => (activeMerke === 'alle' ? filtered : filtered.filter(r => r.merke === activeMerke)),
    [filtered, activeMerke]
  )

  // Produkt-id -> kjedene med avvikende pris
  const outliers = useMemo(() => {
    const keys = retailers.map(r => r.key)
    return new Map(inBrand.map(r => [r.id, priceOutliers(r, keys)]).filter(([, k]) => k.length))
  }, [inBrand, retailers])

  const visible = useMemo(
    () => (onlyOutliers && outliers.size ? inBrand.filter(r => outliers.has(r.id)) : inBrand),
    [inBrand, onlyOutliers, outliers]
  )

  const sorted = useMemo(() => {
    if (!visible.length) return []
    return [...visible].sort((a, b) => compareValues(a[sort.col], b[sort.col], sort.dir))
  }, [visible, sort])

  const stats = useMemo(() => {
    if (!filtered.length) return {}
    const withPrices = filtered.filter(r => r.laveste_pris)
    const avgLow = withPrices.reduce((s,r) => s + Number(r.laveste_pris), 0) / (withPrices.length || 1)
    const avgHigh = withPrices.reduce((s,r) => s + Number(r.hoyeste_pris), 0) / (withPrices.length || 1)
    const coverage = retailers.map(r => ({
      ...r,
      count: filtered.filter(row => row[r.key] !== null && row[r.key] !== undefined).length
    }))
    return { avgLow, avgHigh, coverage, total: filtered.length }
  }, [filtered, retailers])

  async function downloadExcel() {
    // Lazy-load xlsx så det store biblioteket holdes ute av siden til det trengs
    const XLSX = await import('xlsx')
    const rows = sorted.map(row => {
      const prices = retailers.map(r => row[r.key]).filter(v => v != null)
      const min = prices.length ? Math.min(...prices) : null
      const max = prices.length ? Math.max(...prices) : null
      const obj = {
        Produkt: row.produkt,
        Merke: row.merke,
        Varenummer: row.varenummer,
        Kategori: row.kategori,
        'Nivå 1': row.niva1 ?? null,
        'Nivå 2': row.niva2 ?? null,
        'Nivå 3': row.niva3 ?? null,
      }
      retailers.forEach(r => { obj[r.label] = row[r.key] ?? null })
      obj['Laveste pris'] = min
      obj['Høyeste pris'] = max
      obj['Forskjell'] = min != null && max != null ? max - min : null
      return obj
    })
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Priser')
    XLSX.writeFile(wb, `karo-priser-${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  return (
    <div className="app">
      <Header active="/" lastUpdated={lastUpdated} />

      <div className="controls">
        <SearchField value={search} onChange={q => setFilters({ q })} />
        <CategoryFilter rows={data} value={filters} onChange={setFilters} />
        <select
          className="brand-select"
          aria-label="Merke"
          value={activeMerke}
          onChange={e => setFilters({ merke: e.target.value })}
        >
          <option value="alle">Alle merker</option>
          {brands.map(b => <option key={b} value={b}>{b}</option>)}
        </select>
        <div className="controls-right">
          <span className="count-badge">{fmtShort(sorted.length)} produkter</span>
          {outliers.size > 0 && (
            <button
              type="button"
              className={`tab ${onlyOutliers ? 'active' : ''}`}
              onClick={() => setOnlyOutliers(v => !v)}
              aria-pressed={onlyOutliers}
              title="Priser som er mer enn 2,5 ganger så høye eller lave som hos de andre kjedene"
            >
              Prisavvik ({fmtShort(outliers.size)})
            </button>
          )}
          <button
            className={`tab ${showGraphs ? 'active' : ''}`}
            onClick={() => setShowGraphs(!showGraphs)}
            aria-pressed={showGraphs}
          >
            Grafer
          </button>
          <button
            className="btn-excel"
            onClick={downloadExcel}
            disabled={!sorted.length}
          >
            Last ned Excel
          </button>
        </div>
      </div>

      {!loading && stats.total > 0 && (
        <div className="stats-bar">
          <div className="stat">
            <span className="stat-label">Produkter</span>
            <span className="stat-value">{fmtShort(stats.total)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Snitt laveste pris</span>
            <span className="stat-value">{fmt(stats.avgLow)} kr</span>
          </div>
          <div className="stat">
            <span className="stat-label">Snitt høyeste pris</span>
            <span className="stat-value">{fmt(stats.avgHigh)} kr</span>
          </div>
          {stats.coverage?.map(r => (
            <div key={r.key} className="stat">
              <span className="stat-label" style={{color: r.color}}>{r.label}</span>
              <span className="stat-value">{fmtShort(r.count)}</span>
              <span className="stat-sub">produkter med pris</span>
            </div>
          ))}
        </div>
      )}

      {/* Summary Graphs */}
      {showGraphs && loading && <ChartSkeleton />}
      {showGraphs && !loading && visible.length > 0 && (
        <HomeCharts visible={visible} retailers={retailers} />
      )}

      <div className="table-wrap">
        {loading ? (
          <TableSkeleton cols={7} label="Henter priser..." />
        ) : error ? (
          <Message error title={error} action={{ label: 'Prøv igjen', onClick: retry }} />
        ) : sorted.length === 0 ? (
          <Message title="Ingen produkter passer med filtrene">Prøv et annet søk, eller fjern et filter.</Message>
        ) : (
          <table>
            <thead>
              <tr>
                <SortHeader col="produkt" sort={sort} onSort={onSort}>
                  Produkt
                </SortHeader>
                <SortHeader col="kategori" sort={sort} onSort={onSort} className="hide-mobile">
                  Kategori
                </SortHeader>
                {retailers.map(r => (
                  <SortHeader key={r.key} col={r.key} sort={sort} onSort={onSort} align="right" className="th-price">
                    <span className="retailer-dot" style={{ background: r.color }}></span>
                    <span className="retailer-label">{r.label}</span>
                  </SortHeader>
                ))}
                <SortHeader col="laveste_pris" sort={sort} onSort={onSort} align="right">
                  Lavest
                </SortHeader>
                <th className="th-right">Forskjell</th>
              </tr>
            </thead>
            <tbody>
              {sorted.slice(0, rowLimit).map(row => {
                const prices = retailers.map(r => row[r.key]).filter(v => v !== null && v !== undefined)
                const min = prices.length ? Math.min(...prices) : null
                const max = prices.length ? Math.max(...prices) : null
                const spread = min != null && max != null ? max - min : null

                return (
                  <tr key={row.id}>
                    <td className="td-product">
                      <Link className="product-name product-link" href={`/historikk?vare=${encodeURIComponent(row.varenummer)}`} title="Se prishistorikk">{row.produkt}</Link>
                      <div className="product-brand">{row.merke}</div>
                      <div className="product-vn">{row.varenummer}</div>
                    </td>
                    <td className="td-category hide-mobile">
                      <span className={`cat-pill ${CAT_CLASS[row.kategori] || ''}`}>
                        {row.kategori}
                      </span>
                      {categoryPath(row) && <div className="cat-path">{categoryPath(row)}</div>}
                    </td>
                    {retailers.map(r => {
                      const val = row[r.key]
                      const isMin = val !== null && val !== undefined && val === min && prices.length > 1
                      const isMax = val !== null && val !== undefined && val === max && prices.length > 1 && min !== max
                      return (
                        <td key={r.key} className="td-price" data-label={r.label}>
                          {outliers.get(row.id)?.includes(r.key) && <OutlierMark />}
                          {val === null || val === undefined ? (
                            <span className="price-null">—</span>
                          ) : (
                            <span className={`price-val ${isMin ? 'price-lowest' : isMax ? 'price-highest' : ''}`}>
                              {fmt(val)}
                              {isMin && <span className="price-dot" style={{background: 'var(--green)'}}></span>}
                            </span>
                          )}
                        </td>
                      )
                    })}
                    <td className="td-price" data-label="Lavest">
                      {min != null ? (
                        <span className="price-val price-lowest">{fmt(min)}</span>
                      ) : <span className="price-null">—</span>}
                    </td>
                    <td className="td-diff" data-label="Forskjell">
                      {spread != null && spread > 0 ? (
                        <span className="diff-val diff-pos">+{fmt(spread)}</span>
                      ) : spread === 0 ? (
                        <span className="diff-val diff-zero">—</span>
                      ) : (
                        <span className="price-null">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        {!loading && !error && (
          <ShowMore
            shown={Math.min(rowLimit, sorted.length)}
            total={sorted.length}
            onMore={() => setRowLimit(n => n + ROW_STEP)}
            onAll={() => setRowLimit(Infinity)}
          />
        )}
      </div>

      <Footer />
    </div>
  )
}

'use client'
import { useState, useMemo, useDeferredValue } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer,
} from 'recharts'
import { CHART_ANIM, PRICE_DOMAIN } from '@/lib/chartTheme'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { useJsonRows } from '@/lib/useJsonRows'
import { useUrlFilters } from '@/lib/useUrlFilters'
import { priceOutliers } from '@/lib/outliers'
import SearchField from '@/components/SearchField'
import Message from '@/components/Message'
import OutlierMark from '@/components/OutlierMark'
import { deriveRetailers } from '@/lib/retailers'
import CategoryFilter from '@/components/CategoryFilter'
import { NO_FILTER, matchesLevels } from '@/lib/categories'
import { fmt, fmtDate, fmtDateShort, fmtShort } from '@/lib/format'
import { useLastUpdated } from '@/lib/useLastUpdated'
import { matchesSearch } from '@/lib/search'

const TIME_RANGES = [
  { label: '7 dager', value: 7 },
  { label: '30 dager', value: 30 },
  { label: '90 dager', value: 90 },
  { label: 'Alt', value: 0 },
]

function HistoryTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">
        {fmtDate(label)}
      </div>
      {payload.map(p => (
        <div key={p.name} className="chart-tooltip-row">
          <span className="chart-tooltip-dot" style={{ background: p.color }}></span>
          {p.name}: {fmt(p.value)} kr
        </div>
      ))}
    </div>
  )
}

// Produktlisten i sidefeltet tegnes ikke lenger enn dette; resten nås med
// søk eller kategorivalg.
const MAX_LISTED = 200

const FILTERS = { vare: '' }

export default function HistorikkPage() {
  const { rows: products, loading, error: productsError, retry: retryProducts } = useJsonRows('/api/priser')
  const [filters, setFilters] = useUrlFilters(FILTERS)
  const [dager, setDager] = useState(30)
  const [cat, setCat] = useState(NO_FILTER)
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  const lastUpdated = useLastUpdated(products)

  // Valgt produkt ligger i adressen (?vare=), så grafen kan lenkes til.
  const selectedProduct = useMemo(
    () => products.find(p => String(p.varenummer) === filters.vare) ?? null,
    [products, filters.vare]
  )
  const {
    rows: historyData, loading: historyLoading, error: historyError, code: historyCode, retry: retryHistory,
  } = useJsonRows(
    selectedProduct ? `/api/historikk?${new URLSearchParams({ varenummer: selectedProduct.varenummer, dager })}` : null
  )

  const retailers = useMemo(() => {
    const all = [...products, ...historyData]
    return deriveRetailers(all)
  }, [products, historyData])

  const outliers = useMemo(
    () => priceOutliers(selectedProduct, retailers.map(r => r.key)),
    [selectedProduct, retailers]
  )

  const filteredProducts = useMemo(() => {
    let d = products
    d = d.filter(r => matchesLevels(r, cat))
    if (deferredSearch.trim()) d = d.filter(r => matchesSearch(r, deferredSearch))
    return d
  }, [products, cat, deferredSearch])

  // Format history data for the chart
  const chartData = useMemo(() => {
    if (!historyData.length) return []
    const byDate = {}
    historyData.forEach(row => {
      const date = row.dato?.slice(0, 10) || row.sist_oppdatert?.slice(0, 10)
      if (!date) return
      if (!byDate[date]) byDate[date] = { dato: date }
      retailers.forEach(r => {
        if (row[r.key] != null) byDate[date][r.key] = Number(row[r.key])
      })
    })
    return Object.values(byDate).sort((a, b) => a.dato.localeCompare(b.dato))
  }, [historyData, retailers])

  function handleProductSelect(p) {
    setFilters({ vare: String(p.varenummer) })
    // På mobil ligger listen over grafen: lukk den når valget er gjort
    if (window.innerWidth <= 768) setSidebarOpen(false)
  }

  return (
    <div className="app">
      <Header active="/historikk" lastUpdated={lastUpdated} />

      <div className="controls">
        <SearchField value={search} onChange={setSearch} />
        <CategoryFilter rows={products} value={cat} onChange={setCat} />
      </div>

      <div className="historikk-layout">
        {/* Product list sidebar */}
        <div className={`historikk-sidebar ${!sidebarOpen ? 'collapsed' : ''}`}>
          <button
            type="button"
            className="historikk-sidebar-header"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-expanded={sidebarOpen}
          >
            <span>Velg produkt ({fmtShort(filteredProducts.length)})</span>
            <span aria-hidden="true">{sidebarOpen ? '▲' : '▼'}</span>
          </button>
          {sidebarOpen && (
            <>
              {loading ? (
                <div className="loading"><div className="spinner"></div> Laster...</div>
              ) : productsError ? (
                <Message compact error title={productsError} action={{ label: 'Prøv igjen', onClick: retryProducts }} />
              ) : filteredProducts.length === 0 ? (
                <Message compact title="Ingen produkter passer med filtrene" />
              ) : (
                <div className="historikk-product-list">
                  {filteredProducts.slice(0, MAX_LISTED).map(p => (
                    <button
                      key={p.id}
                      className={`historikk-product-item ${selectedProduct?.id === p.id ? 'active' : ''}`}
                      aria-current={selectedProduct?.id === p.id ? 'true' : undefined}
                      onClick={() => handleProductSelect(p)}
                    >
                      <div className="product-name">{p.produkt}</div>
                      <div className="product-brand">{p.merke}</div>
                      <div className="product-vn">{p.varenummer}</div>
                    </button>
                  ))}
                  {filteredProducts.length > MAX_LISTED && (
                    <div className="cat-path" style={{ padding: '0.75rem' }}>
                      Viser {MAX_LISTED} av {filteredProducts.length}. Søk eller velg kategori for å snevre inn.
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Chart area */}
        <div className="historikk-main">
          {!selectedProduct ? (
            filters.vare && loading ? (
              <div className="loading"><div className="spinner"></div> Henter produktet...</div>
            ) : (
              <Message title={filters.vare && !productsError ? `Fant ikke varenummer ${filters.vare}` : 'Ingen produkt valgt'}>
                Velg et produkt fra listen for å se prishistorikken.
              </Message>
            )
          ) : (
            <>
              <div className="historikk-chart-header">
                <div>
                  <h2 className="chart-title">{selectedProduct.produkt}</h2>
                  <p className="chart-desc">{selectedProduct.merke} &middot; {selectedProduct.varenummer} &middot; {[selectedProduct.kategori, selectedProduct.niva1, selectedProduct.niva2].filter(Boolean).join(' › ')}</p>
                </div>
                <div className="filter-tabs">
                  {TIME_RANGES.map(r => (
                    <button
                      key={r.value}
                      aria-pressed={dager === r.value}
              className={`tab ${dager === r.value ? 'active' : ''}`}
                      onClick={() => setDager(r.value)}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Current prices card */}
              <div className="historikk-current-prices">
                <div className="historikk-prices-label">Nåværende priser</div>
                <div className="historikk-prices-grid">
                  {retailers.map(r => (
                    <div key={r.key} className="historikk-price-card">
                      <span className="retailer-dot" style={{ background: r.color }}></span>
                      <span className="historikk-price-retailer">{r.label}</span>
                      <span className="historikk-price-value">
                        {selectedProduct[r.key] != null
                          ? `${fmt(selectedProduct[r.key])} kr`
                          : '—'}
                      </span>
                      {outliers.includes(r.key) && <OutlierMark />}
                    </div>
                  ))}
                </div>
              </div>

              {historyError ? (
                <div className="chart-card chart-card-stacked">
                  {historyCode === 'TABLE_NOT_FOUND' ? (
                    <Message compact title="Prishistorikk er ikke tilgjengelig ennå">Den vises her når databasen er satt opp.</Message>
                  ) : (
                    <Message compact error title={historyError} action={{ label: 'Prøv igjen', onClick: retryHistory }} />
                  )}
                </div>
              ) : historyLoading ? (
                <div className="chart-card chart-card-stacked" role="status" aria-label="Henter prishistorikk">
                  <span className="skeleton skeleton-title" />
                  <span className="skeleton skeleton-line skeleton-line-short" />
                  <span className="skeleton skeleton-chart" style={{ height: 350 }} />
                </div>
              ) : chartData.length === 0 ? (
                <div className="chart-card chart-card-stacked">
                  <Message compact title="Ingen priser i perioden">Velg en lengre periode.</Message>
                </div>
              ) : (
                <div className="chart-card chart-card-stacked">
                  <h3 className="chart-title">Prisutvikling</h3>
                  <p className="chart-desc">{chartData.length} datapunkter i perioden</p>
                  <ResponsiveContainer width="100%" height={350}>
                    <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                      <CartesianGrid stroke="var(--karo-gridline)" strokeWidth={0.75} />
                      <XAxis
                        dataKey="dato"
                        tick={{ fontSize: 12, fontFamily: 'inherit' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={fmtDateShort}
                      />
                      <YAxis
                        tick={{ fontSize: 12, fontFamily: 'inherit' }}
                        axisLine={false}
                        tickLine={false}
                        width={55}
                        domain={PRICE_DOMAIN}
                        tickFormatter={v => `${Math.round(v)} kr`}
                      />
                      <Tooltip content={<HistoryTooltip />} />
                      <Legend
                        wrapperStyle={{ fontSize: '0.8rem', fontFamily: 'inherit' }}
                      />
                      {retailers.map(r => (
                        <Line
                          {...CHART_ANIM}
                          key={r.key}
                          type="stepAfter"
                          dataKey={r.key}
                          name={r.label}
                          stroke={r.color}
                          strokeWidth={2}
                          dot={chartData.length <= 31 ? { r: 3, strokeWidth: 2, fill: 'var(--surface)' } : false}
                          activeDot={{ r: 5 }}
                          connectNulls
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                  {chartData.length === 1 && (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '0.75rem', textAlign: 'center' }}>
                      Kun nåværende priser tilgjengelig — historiske data vil bygges opp over tid.
                    </p>
                  )}
                </div>
              )}

              {/* History table */}
              {chartData.length > 0 && (
                <div className="chart-card chart-card-stacked">
                  <h3 className="chart-title">Prisdata</h3>
                  <div className="table-wrap" style={{ padding: 0 }}>
                    <table>
                      <thead>
                        <tr>
                          <th>Dato</th>
                          {retailers.map(r => (
                            <th key={r.key} style={{ textAlign: 'right' }}>
                              <div className="retailer-header" style={{ justifyContent: 'flex-end' }}>
                                <span className="retailer-dot" style={{ background: r.color }}></span>
                                <span className="retailer-label">{r.label}</span>
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[...chartData].reverse().map(row => (
                          <tr key={row.dato}>
                            <td>{fmtDate(row.dato)}</td>
                            {retailers.map(r => (
                              <td key={r.key} className="td-price">
                                {row[r.key] != null
                                  ? <span className="price-val">{fmt(row[r.key])}</span>
                                  : <span className="price-null">—</span>}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <Footer />
    </div>
  )
}

'use client'
import { useState, useMemo, useDeferredValue } from 'react'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { TableSkeleton } from '@/components/Skeleton'
import CategoryFilter from '@/components/CategoryFilter'
import ShowMore, { ROW_STEP } from '@/components/ShowMore'
import { CAT_CLASS, NO_FILTER, matchesLevels, categoryPath } from '@/lib/categories'
import { fmtDate, fmtShort } from '@/lib/format'
import { matchesSearch } from '@/lib/search'
import { compareValues } from '@/lib/sort'
import { useSort } from '@/lib/useSort'
import SortHeader from '@/components/SortHeader'
import { useJsonRows } from '@/lib/useJsonRows'
import { useLastUpdated } from '@/lib/useLastUpdated'
import SearchField from '@/components/SearchField'
import Message from '@/components/Message'

export default function ProdukterPage() {
  const { rows: data, loading, error, retry } = useJsonRows('/api/produkter')
  const lastUpdated = useLastUpdated(data)
  const [search, setSearch]     = useState('')
  const deferredSearch = useDeferredValue(search)
  const [cat, setCat]           = useState(NO_FILTER)
  const [rowLimit, setRowLimit] = useState(ROW_STEP)
  const [sort, onSort]          = useSort('kategori')


  const categories = useMemo(() => {
    return [...new Set(data.map(r => r.kategori).filter(Boolean))].sort()
  }, [data])

  const brands = useMemo(() => {
    return [...new Set(data.map(r => r.merke).filter(Boolean))].sort()
  }, [data])

  const filtered = useMemo(() => {
    let d = data
    d = d.filter(r => matchesLevels(r, cat))
    if (deferredSearch.trim()) d = d.filter(r => matchesSearch(r, deferredSearch))
    return [...d].sort((a, b) => compareValues(a[sort.col], b[sort.col], sort.dir))
  }, [data, cat, deferredSearch, sort])

  // Stats by category
  const categoryStats = useMemo(() => {
    const stats = {}
    data.forEach(r => {
      if (!r.kategori) return
      if (!stats[r.kategori]) stats[r.kategori] = { count: 0, brands: new Set() }
      stats[r.kategori].count++
      if (r.merke) stats[r.kategori].brands.add(r.merke)
    })
    return stats
  }, [data])

  async function downloadExcel() {
    // Lazy-load xlsx så det store biblioteket holdes ute av siden til det trengs
    const XLSX = await import('xlsx')
    const rows = filtered.map(row => ({
      Produkt: row.produkt,
      Merke: row.merke,
      Varenummer: row.varenummer,
      Kategori: row.kategori,
      'Nivå 1': row.niva1 ?? null,
      'Nivå 2': row.niva2 ?? null,
      'Nivå 3': row.niva3 ?? null,
      Segment: row.segment ?? null,
      'Sist oppdatert': row.sist_oppdatert
        ? new Date(row.sist_oppdatert).toLocaleDateString('nb-NO')
        : '',
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Produkter')
    XLSX.writeFile(wb, `karo-produkter-${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  return (
    <div className="app">
      <Header active="/produkter" lastUpdated={lastUpdated} />

      <div className="controls">
        <SearchField value={search} onChange={setSearch} />
        <CategoryFilter rows={data} value={cat} onChange={setCat} />
        <div className="controls-right">
          <span className="count-badge">{fmtShort(filtered.length)} produkter</span>
          <button
            className="btn-excel"
            onClick={downloadExcel}
            disabled={!filtered.length}
          >
            Last ned Excel
          </button>
        </div>
      </div>

      {/* Category summary cards */}
      {!loading && data.length > 0 && (
        <div className="stats-bar">
          <div className="stat">
            <span className="stat-label">Totalt produkter</span>
            <span className="stat-value">{fmtShort(data.length)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Kategorier</span>
            <span className="stat-value">{categories.length}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Merker</span>
            <span className="stat-value">{brands.length}</span>
          </div>
          {Object.entries(categoryStats).sort(([a], [b]) => a.localeCompare(b)).map(([cat, s]) => (
            <div key={cat} className="stat">
              <span className="stat-label">{cat}</span>
              <span className="stat-value">{fmtShort(s.count)}</span>
              <span className="stat-sub">{s.brands.size} merker</span>
            </div>
          ))}
        </div>
      )}

      <div className="table-wrap">
        {loading ? (
          <TableSkeleton cols={5} label="Henter produkter..." />
        ) : error ? (
          <Message error title={error} action={{ label: 'Prøv igjen', onClick: retry }} />
        ) : filtered.length === 0 ? (
          <Message title="Ingen produkter passer med filtrene">Prøv et annet søk, eller fjern et filter.</Message>
        ) : (
          <table>
            <thead>
              <tr>
                <SortHeader col="varenummer" sort={sort} onSort={onSort} style={{ width: '120px' }}>
                  Varenummer
                </SortHeader>
                <SortHeader col="produkt" sort={sort} onSort={onSort}>
                  Produkt
                </SortHeader>
                <SortHeader col="merke" sort={sort} onSort={onSort} style={{ width: '160px' }}>
                  Merke
                </SortHeader>
                <SortHeader col="kategori" sort={sort} onSort={onSort} style={{ width: '220px' }}>
                  Kategori
                </SortHeader>
                <th style={{ width: '140px' }}>Sist oppdatert</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, rowLimit).map(row => (
                <tr key={row.id}>
                  <td>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {row.varenummer || '—'}
                    </span>
                  </td>
                  <td>
                    <span className="product-name">{row.produkt}</span>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.78rem' }}>{row.merke || '—'}</span>
                  </td>
                  <td className="td-category">
                    <span className={`cat-pill ${CAT_CLASS[row.kategori] || ''}`}>
                      {row.kategori}
                    </span>
                    {categoryPath(row) && <div className="cat-path">{categoryPath(row)}</div>}
                  </td>
                  <td>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {row.sist_oppdatert
                        ? fmtDate(row.sist_oppdatert)
                        : '—'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && !error && (
          <ShowMore
            shown={Math.min(rowLimit, filtered.length)}
            total={filtered.length}
            onMore={() => setRowLimit(n => n + ROW_STEP)}
            onAll={() => setRowLimit(Infinity)}
          />
        )}
      </div>

      <Footer left={'Karo Healthcare Norway \u00b7 Produkter som overvåkes'} />
    </div>
  )
}

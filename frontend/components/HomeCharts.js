'use client'
import { useMemo } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, PieChart, Pie,
} from 'recharts'
import { CHART_ANIM } from '@/lib/chartTheme'
import { fmt, fmtShort } from '@/lib/format'
import { cheapestShare, median } from '@/lib/insights'

// Grafene på Tabell-siden. Ligger i egen komponent slik at recharts kan
// lastes etter tabellen (via next/dynamic) og ikke forsinker første visning.

// Smale trinn der de fleste prisene ligger. Like brede trinn opp til den
// dyreste varen ville samlet nesten alt i det første.
const PRICE_STEPS = [0, 50, 100, 150, 200, 300, 500, 1000]

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{label}</div>
      {payload.map(p => (
        <div key={p.name || p.dataKey} className="chart-tooltip-row">
          <span className="chart-tooltip-dot" style={{ background: p.payload?.color || p.color || p.fill }}></span>
          {p.name}: {fmt(p.value)} kr
        </div>
      ))}
    </div>
  )
}

function PieTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-row">
        <span className="chart-tooltip-dot" style={{ background: payload[0].payload?.color }}></span>
        {payload[0].name}: {payload[0].value} % av produktene
      </div>
    </div>
  )
}

function renderPieLabel({ name, value, cx, x, y }) {
  const anchor = x > cx ? 'start' : 'end'
  return (
    <text x={x} y={y} textAnchor={anchor} dominantBaseline="central" fontSize={12} fontFamily="inherit" fill="var(--text)">
      {name} ({value} %)
    </text>
  )
}

export default function HomeCharts({ visible, retailers }) {
  // Average price per retailer
  const avgByRetailer = useMemo(() => {
    if (!visible.length) return []
    return retailers.map(r => {
      const vals = visible.map(row => row[r.key]).filter(v => v != null).map(Number)
      return {
        name: r.label,
        snitt: vals.length ? +(vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2) : 0,
        color: r.color,
      }
    })
  }, [visible, retailers])

  // Cheapest retailer distribution
  const cheapestDist = useMemo(() => {
    if (!visible.length) return []
    // Deler flere kjeder laveste pris, deles produktet mellom dem
    const { andel } = cheapestShare(visible, retailers.map(r => r.key))
    return retailers.map(r => ({ name: r.label, value: Math.round(andel[r.key]), color: r.color })).filter(e => e.value > 0)
  }, [visible, retailers])

  // Price range distribution (histogram-like)
  const priceDistribution = useMemo(() => {
    if (!visible.length) return []
    const prices = visible.map(r => r.laveste_pris).filter(v => v != null).map(Number)
    if (!prices.length) return []
    return PRICE_STEPS.map((lo, i) => {
      const hi = PRICE_STEPS[i + 1] ?? Infinity
      return {
        start: hi === Infinity ? `${lo}+` : String(lo),
        range: hi === Infinity ? `Over ${lo}` : `${lo}–${hi}`,
        count: prices.filter(p => p >= lo && p < hi).length,
      }
    })
  }, [visible])

  // Median, så enkelte feilleste priser ikke bestemmer høyden på søylen
  const spreadByCategory = useMemo(() => {
    const cats = [...new Set(visible.map(r => r.kategori).filter(Boolean))]
    return cats.map(cat => {
      const spreads = visible.filter(r => r.kategori === cat).map(row => {
        const prices = retailers.map(r => row[r.key]).filter(v => v != null).map(Number)
        return prices.length < 2 ? null : Math.max(...prices) - Math.min(...prices)
      }).filter(s => s !== null)
      return { name: cat, spread: median(spreads) ?? 0 }
    }).sort((a, b) => b.spread - a.spread)
  }, [visible, retailers])

  return (
    <div className="charts-grid table-charts">
      {/* Average price per retailer */}
      <div className="chart-card">
        <h3 className="chart-title">Snittpris per apotek</h3>
        <p className="chart-desc">Snitt av varene kjeden fører. Utvalget er ulikt fra kjede til kjede; se Grafer for like varer</p>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={avgByRetailer} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
            <CartesianGrid stroke="var(--karo-gridline)" strokeWidth={0.75} vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 12, fontFamily: 'inherit' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 12, fontFamily: 'inherit' }} axisLine={false} tickLine={false} width={50} />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'var(--surface-alt)' }} />
            <Bar {...CHART_ANIM} dataKey="snitt" name="Snittpris" >
              {avgByRetailer.map(e => <Cell key={e.name} fill={e.color} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Cheapest retailer pie */}
      <div className="chart-card">
        <h3 className="chart-title">Billigst oftest</h3>
        <p className="chart-desc">Andel av produktene der kjeden har lavest pris, blant varer minst to kjeder fører</p>
        <ResponsiveContainer width="100%" height={260}>
          <PieChart margin={{ top: 10, right: 80, bottom: 10, left: 80 }}>
            <Pie
              {...CHART_ANIM}
              data={cheapestDist}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              outerRadius={70}
              innerRadius={32}
              label={renderPieLabel}
              labelLine={{ stroke: 'var(--text-faint)' }}
            >
              {cheapestDist.map(e => <Cell key={e.name} fill={e.color} />)}
            </Pie>
            <Tooltip content={<PieTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>

      {/* Price distribution histogram */}
      {priceDistribution.length > 0 && (
        <div className="chart-card">
          <h3 className="chart-title">Prisfordeling</h3>
          <p className="chart-desc">Antall produkter etter laveste pris. Tallet under søylen er prisen den starter på, i kroner</p>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={priceDistribution} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid stroke="var(--karo-gridline)" strokeWidth={0.75} vertical={false} />
              <XAxis dataKey="start" interval={0} tick={{ fontSize: 12, fontFamily: 'inherit' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fontFamily: 'inherit' }} axisLine={false} tickLine={false} width={44} />
              <Tooltip formatter={(v) => [`${fmtShort(v)} produkter`, 'Antall']} labelFormatter={(_, p) => `${p?.[0]?.payload.range ?? ''} kr`} labelStyle={{ fontFamily: 'inherit' }} cursor={{ fill: 'var(--surface-alt)' }} />
              <Bar {...CHART_ANIM} dataKey="count" name="Antall" fill="var(--karo-navy)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Spread by category */}
      {spreadByCategory.length > 1 && (
        <div className="chart-card">
          <h3 className="chart-title">Prisforskjeller per kategori</h3>
          <p className="chart-desc">Median forskjell mellom dyrest og billigst kjede, i kroner</p>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={spreadByCategory} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid stroke="var(--karo-gridline)" strokeWidth={0.75} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fontFamily: 'inherit' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fontFamily: 'inherit' }} axisLine={false} tickLine={false} width={40} />
              <Tooltip formatter={(v) => `${fmt(v)} kr`} labelStyle={{ fontFamily: 'inherit' }} />
              <Bar {...CHART_ANIM} dataKey="spread" name="Median prisforskjell" fill="var(--karo-plum)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

    </div>
  )
}

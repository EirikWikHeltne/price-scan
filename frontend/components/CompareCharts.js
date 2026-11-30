'use client'
import { useMemo } from 'react'
import { useTip } from '@/components/useTip'
import { MIN_ANTALL, retailerIndex, cheapestShare, spreadBuckets, isKaro } from '@/lib/insights'

// Tre enkle grafer for Grafer-siden. Hver starter med én setning som sier
// hva grafen viser, regnet ut fra de filtrerte produktene. Når segmentene
// finnes, sammenligner de Karo-produktene med alle andre produkter (egne
// merker og andre merker). Tegnes med HTML/CSS (se «SAMMENLIGN-GRAFER» i
// globals.css).

const pct0 = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 0 })
// Setningen øverst bygger bare på kjeder med minst så mange produkter i
// hver gruppe, så en kjede med en håndfull varer ikke blir hovedpoenget.
const LEAD_MIN = 20

const signed = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 0, signDisplay: 'exceptZero' })

const KARO = { key: 'karo', label: 'Karo', cls: 'cmp-karo' }
const OTHER = { key: 'andre', label: 'Andre merker', cls: 'cmp-other' }
const ALL = { key: 'alle', label: 'Alle produkter', cls: 'cmp-karo' }

function niceMax(value, steps) {
  return steps.find(s => s >= value) ?? steps[steps.length - 1]
}

function Legend({ series }) {
  if (series.length < 2) return null
  return (
    <div className="insight-legend insight-legend-series">
      {series.map(s => (
        <span key={s.key} className="insight-legend-item">
          <span className={`cmp-swatch ${s.cls}`}></span>{s.label}
        </span>
      ))}
    </div>
  )
}

// Rader med én eller to stolper hver. `diverging`: stolpene går ut fra en
// midtlinje (0), ellers fra venstre kant.
function PairBars({ rows, series, max, diverging, format, axis }) {
  const { bind, node } = useTip()
  return (
    <>
      <div className={`cmp-bars${diverging ? ' cmp-diverging' : ''}`}>
        {rows.map(r => (
          <div key={r.label} className="cmp-row" tabIndex={0} {...bind(
            <>
              <div className="chart-tooltip-label">{r.label}</div>
              {series.map(s => r.values[s.key] && (
                <div key={s.key}>{s.label}: {format(r.values[s.key].value)}</div>
              ))}
              {r.note && <div className="insight-tip-sub">{r.note}</div>}
            </>
          )}>
            <span className="cmp-name">{r.label}</span>
            <span className="cmp-track">
              {series.map(s => {
                const v = r.values[s.key]?.value
                if (v == null) return <span key={s.key} className="cmp-lane"></span>
                const w = Math.min(diverging ? 50 : 100, Math.abs(v) / max * (diverging ? 50 : 100))
                const style = !diverging ? { left: 0, width: `${w}%` }
                  : v < 0 ? { right: '50%', width: `${w}%` } : { left: '50%', width: `${w}%` }
                return (
                  <span key={s.key} className="cmp-lane">
                    <span className={`cmp-bar ${s.cls}`} style={style}></span>
                  </span>
                )
              })}
            </span>
            <span className="cmp-values">
              {series.map(s => (
                <span key={s.key} className={`cmp-value ${s.cls}-text`}>
                  {r.values[s.key] ? format(r.values[s.key].value) : '–'}
                </span>
              ))}
            </span>
          </div>
        ))}
        <div className="cmp-row cmp-axis" aria-hidden="true">
          <span className="cmp-name"></span>
          <span className="cmp-track">
            {axis.map(([pos, text]) => <span key={pos} style={{ left: `${pos}%` }}>{text}</span>)}
          </span>
          <span className="cmp-values"></span>
        </div>
      </div>
      {node}
    </>
  )
}

function Card({ title, lead, sub, wide, children }) {
  return (
    <div className={`chart-card${wide ? ' chart-card-wide' : ''}`}>
      <h3 className="chart-title">{title}</h3>
      {lead && <p className="cmp-lead">{lead}</p>}
      <p className="chart-desc">{sub}</p>
      {children}
    </div>
  )
}

// 1. Prisnivået på Karo-produkter mot andre merker, per kjede.
function KaroIndexByChain({ rows, retailers }) {
  const data = useMemo(() => {
    const keys = retailers.map(r => r.key)
    const k = Object.fromEntries(retailerIndex(rows.filter(isKaro), keys).map(d => [d.key, d]))
    const o = Object.fromEntries(retailerIndex(rows.filter(r => !isKaro(r)), keys).map(d => [d.key, d]))
    return retailers
      .filter(r => k[r.key]?.antall >= MIN_ANTALL && o[r.key]?.antall >= MIN_ANTALL)
      .map(r => ({
        label: r.label,
        values: { karo: { value: k[r.key].index - 100 }, andre: { value: o[r.key].index - 100 } },
        solid: k[r.key].antall >= LEAD_MIN && o[r.key].antall >= LEAD_MIN,
        note: `${k[r.key].antall} Karo-produkter · ${o[r.key].antall} andre`,
      }))
      .sort((a, b) => b.values.karo.value - a.values.karo.value)
  }, [rows, retailers])

  if (data.length < 2) return null

  const gap = d => d.values.karo.value - d.values.andre.value
  const pool = data.some(d => d.solid) ? data.filter(d => d.solid) : data
  const top = pool.reduce((a, d) => Math.abs(gap(d)) > Math.abs(gap(a)) ? d : a)
  const side = v => `${pct0.format(Math.abs(v))} % ${v < 0 ? 'under' : 'over'}`
  const max = niceMax(Math.max(...data.flatMap(d => [d.values.karo.value, d.values.andre.value].map(Math.abs))), [5, 10, 15, 20, 30, 50, 100])

  return (
    <Card
      title="Karo-prisene hos hver kjede"
      lead={`${top.label} ligger ${side(top.values.karo.value)} snittet på Karo-produkter, mot ${side(top.values.andre.value)} på andre merker.`}
      sub="Hvor mye kjeden i snitt tar over eller under markedssnittet for de samme produktene"
    >
      <Legend series={[KARO, OTHER]} />
      <PairBars
        rows={data}
        series={[KARO, OTHER]}
        max={max}
        diverging
        format={v => `${signed.format(v)} %`}
        axis={[[0, `−${max} %`], [50, 'Markedssnitt'], [100, `+${max} %`]]}
      />
    </Card>
  )
}

// 2. Hvilken kjede som oftest har lavest pris.
function CheapestChain({ rows, retailers, split }) {
  const data = useMemo(() => {
    const keys = retailers.map(r => r.key)
    const sets = split
      ? { karo: cheapestShare(rows.filter(isKaro), keys), andre: cheapestShare(rows.filter(r => !isKaro(r)), keys) }
      : { alle: cheapestShare(rows, keys) }
    const first = split ? 'karo' : 'alle'
    const rowsOut = retailers
      .map(r => ({
        label: r.label,
        values: Object.fromEntries(Object.entries(sets).filter(([, s]) => s.antall).map(([k, s]) => [k, { value: s.andel[r.key] }])),
      }))
      .filter(r => r.values[first] && Object.values(r.values).some(v => v.value > 0))
      .sort((a, b) => b.values[first].value - a.values[first].value)
    return { rows: rowsOut, sets, first }
  }, [rows, retailers, split])

  if (!data.sets[data.first].antall) return null

  const series = split ? [KARO, OTHER] : [ALL]
  const top = data.rows[0]
  const max = niceMax(Math.max(...data.rows.flatMap(r => Object.values(r.values).map(v => v.value))), [10, 20, 30, 40, 50, 60, 80, 100])
  const lead = split
    ? `${top.label} har lavest pris på ${pct0.format(top.values.karo.value)} % av Karo-produktene${top.values.andre ? `, mot ${pct0.format(top.values.andre.value)} % av de andre produktene` : ''}.`
    : `${top.label} har lavest pris på ${pct0.format(top.values.alle.value)} % av produktene.`

  return (
    <Card title="Hvem er billigst?" lead={lead} sub="Andel av produktene der kjeden har den laveste prisen. Produkter med lik laveste pris hos flere kjeder deles mellom dem">
      <Legend series={series} />
      <PairBars
        rows={data.rows}
        series={series}
        max={max}
        format={v => `${pct0.format(v)} %`}
        axis={[[0, '0 %'], [50, `${max / 2} %`], [100, `${max} %`]]}
      />
    </Card>
  )
}

// 3. Hvor mye dyrere den dyreste kjeden er enn den billigste.
function PriceGaps({ rows, retailers, split }) {
  const data = useMemo(() => {
    const keys = retailers.map(r => r.key)
    const all = spreadBuckets(rows, keys)
    const sets = split
      ? { karo: spreadBuckets(rows.filter(isKaro), keys), andre: spreadBuckets(rows.filter(r => !isKaro(r)), keys) }
      : { alle: all }
    const rowsOut = all.grupper.map((g, i) => ({
      label: g.label,
      values: Object.fromEntries(Object.entries(sets).filter(([, s]) => s.antall).map(([k, s]) => [k, { value: s.grupper[i].andel }])),
      note: Object.entries(sets).map(([k, s]) => `${s.grupper[i].antall} ${k === 'karo' ? 'Karo-produkter' : k === 'andre' ? 'andre' : 'produkter'}`).join(' · '),
    }))
    return { all, sets, rows: rowsOut }
  }, [rows, retailers, split])

  if (!data.all.antall) return null

  const series = split ? [KARO, OTHER] : [ALL]
  const m = Math.round(data.all.medianPct)
  const karoM = split && data.sets.karo.antall ? Math.round(data.sets.karo.medianPct) : null
  const max = niceMax(Math.max(...data.rows.flatMap(r => Object.values(r.values).map(v => v.value))), [10, 20, 30, 40, 50, 60, 80, 100])
  const lead = `På halvparten av produktene koster den dyreste kjeden minst ${m} % mer enn den billigste. ` +
    `En vare til 100 kr hos den billigste koster da ${100 + m} kr eller mer hos den dyreste.` +
    (karoM != null ? ` For Karo-produktene er tallet ${karoM} %.` : '')

  return (
    <Card title="Hvor store er prisforskjellene?" lead={lead} sub="Andel av produktene etter hvor mye dyrere den dyreste kjeden er enn den billigste">
      <Legend series={series} />
      <PairBars
        rows={data.rows}
        series={series}
        max={max}
        format={v => `${pct0.format(v)} %`}
        axis={[[0, '0 %'], [50, `${max / 2} %`], [100, `${max} % av produktene`]]}
      />
    </Card>
  )
}

export default function CompareCharts({ rows, retailers, hasSegments }) {
  const split = hasSegments && rows.some(isKaro) && rows.some(r => !isKaro(r))
  return (
    <>
      {split && <KaroIndexByChain rows={rows} retailers={retailers} />}
      <CheapestChain rows={rows} retailers={retailers} split={split} />
      <PriceGaps rows={rows} retailers={retailers} split={split} />
    </>
  )
}

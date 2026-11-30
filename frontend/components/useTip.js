'use client'
import { useState, useCallback } from 'react'
import { createPortal } from 'react-dom'

// Ett verktøytips som følger pekeren, og som også vises ved tastaturfokus.
export function useTip() {
  const [tip, setTip] = useState(null)
  const show = useCallback((e, content) => {
    let x = e.clientX, y = e.clientY
    if (!x && !y) { // fokus fra tastatur: plasser ved elementet
      const r = e.currentTarget.getBoundingClientRect()
      x = r.left + r.width / 2
      y = r.top
    }
    setTip({ x, y, content })
  }, [])
  const hide = useCallback(() => setTip(null), [])
  const bind = content => ({
    onMouseMove: e => show(e, content),
    onMouseLeave: hide,
    onFocus: e => show(e, content),
    onBlur: hide,
  })
  // Tegnes rett i <body>: kortene har en transform-animasjon, og inne i dem
  // ville position: fixed blitt regnet fra kortet i stedet for vinduet.
  const node = tip && createPortal(
    <div
      className="chart-tooltip insight-tip"
      role="status"
      style={{
        left: Math.min(tip.x + 14, (typeof window !== 'undefined' ? window.innerWidth : 9999) - 240),
        top: tip.y + 14,
      }}
    >
      {tip.content}
    </div>,
    document.body
  )
  return { bind, node }
}

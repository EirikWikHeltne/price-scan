import { median } from './insights.js'

// En pris regnes som et avvik når den er mer enn 2,5 ganger så høy eller lav
// som medianen hos de andre kjedene. Slike priser er oftest lest feil fra
// nettsiden (en annen vare eller en flerpakning), men kan også være ekte
// tilbud. De merkes derfor, og fjernes ikke.
const FACTOR = 2.5

// Kjedene med avvikende pris for et produkt. Med pris hos bare to kjeder går
// det ikke an å vite hvem av dem som avviker, så da merkes ingen.
export function priceOutliers(row, keys) {
  const prices = keys.map(k => [k, Number(row?.[k])]).filter(([, p]) => p > 0)
  if (prices.length < 3) return []
  return prices
    .filter(([key, p]) => {
      const others = median(prices.filter(([k]) => k !== key).map(([, v]) => v))
      return p > others * FACTOR || p < others / FACTOR
    })
    .map(([key]) => key)
}

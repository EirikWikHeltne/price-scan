const TEXT = 'Avviker mye fra de andre kjedene. Prisen kan være lest feil.'

export default function OutlierMark() {
  return <span className="outlier-mark" title={TEXT}><span aria-hidden="true">Sjekk</span><span className="sr-only">{TEXT}</span></span>
}

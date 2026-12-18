export default function Footer({ left, right = 'Oppdateres daglig kl. 03:00' }) {
  return (
    <footer className="footer">
      <span>{left ?? 'Karo Healthcare Norway \u00b7 Prisdata fra Farmasiet, Boots, Vitusapotek, Apotek 1'}</span>
      <span className="footer-right">
        <span>{right}</span>
        {/* Liten logo nederst til høyre, som på Karo-malens innholdssider */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/karo-healthcare-navy.svg" alt="Karo Healthcare" className="footer-logo" width="48" height="22" />
      </span>
    </footer>
  )
}

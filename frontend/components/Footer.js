import CookieSettingsButton from './CookieSettingsButton'

export default function Footer({ left, right = 'Prisene hentes én gang i døgnet' }) {
  return (
    <footer className="footer">
      <span>{left ?? 'Karo Healthcare Norway \u00b7 Prisdata fra Apotek 1, Apotera, Boots, Farmasiet, Oda og Vitusapotek'}</span>
      <span className="footer-right">
        <span>{right}</span>
        <CookieSettingsButton />
        {/* Liten logo nederst til høyre, som på Karo-malens innholdssider */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/karo-healthcare-navy.svg" alt="Karo Healthcare" className="footer-logo" width="48" height="22" />
      </span>
    </footer>
  )
}

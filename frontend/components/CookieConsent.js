'use client'
import { useEffect, useRef } from 'react'
import { startAnalytics, stopAnalytics } from '@/lib/analytics'
import { saveConsent, useConsent } from '@/lib/useConsent'

/** `track` er bare på i produksjon, så testing ikke havner i statistikken. */
export default function CookieConsent({ track }) {
  const { consent, reopened } = useConsent()
  const bannerRef = useRef(null)

  useEffect(() => {
    if (consent === 'ja') {
      if (track) startAnalytics()
    } else if (consent !== undefined) {
      stopAnalytics()
    }
  }, [consent, track])

  // Åpnet fra bunnteksten: flytt fokus hit, og tilbake når valget er tatt.
  useEffect(() => {
    if (!reopened) return
    const opener = document.activeElement
    bannerRef.current?.focus()
    return () => opener?.focus()
  }, [reopened])

  if (consent === undefined || (consent && !reopened)) return null

  return (
    <section ref={bannerRef} tabIndex={-1} className="cookie-banner" aria-labelledby="cookie-title">
      <div className="cookie-text">
        <h2 id="cookie-title" className="cookie-title">Kan vi telle besøket ditt?</h2>
        <p>
          Vi bruker Google Analytics til å se hvor mange som bruker siden, og hvilke sider de besøker.
          Sier du ja, lagrer Google informasjonskapsler i nettleseren din i inntil ett år. Ingenting brukes til annonser.
          Siden virker like godt om du sier nei, og du kan endre valget nederst på siden.{' '}
          <a href="https://policies.google.com/technologies/partner-sites?hl=no" target="_blank" rel="noreferrer">
            Slik bruker Google opplysningene
          </a>
        </p>
        {reopened && consent && (
          <p className="cookie-current">Du har sagt {consent} til statistikk.</p>
        )}
      </div>
      {/* Ja og nei ser like ut med vilje: det skal være like lett å avslå. */}
      <div className="cookie-actions">
        <button type="button" className="cookie-btn" onClick={() => saveConsent('nei')}>Nei takk</button>
        <button type="button" className="cookie-btn" onClick={() => saveConsent('ja')}>Ja, det er greit</button>
      </div>
    </section>
  )
}

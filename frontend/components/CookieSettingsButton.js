'use client'
import { reopenConsent } from '@/lib/useConsent'

export default function CookieSettingsButton() {
  return (
    <button type="button" className="footer-link" onClick={reopenConsent}>Informasjonskapsler</button>
  )
}

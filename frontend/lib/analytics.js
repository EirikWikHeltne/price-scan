import { CONSENT_DAYS, analyticsCookieNames, cookieDomains } from './consent.js'

export const GA_ID = 'G-MDM0MH6V4G'

let loaded = false

// Henter Google Analytics. Skal bare kalles etter samtykke: før det går det
// ingen kall til Google, og ingen informasjonskapsler settes.
export function startAnalytics() {
  window[`ga-disable-${GA_ID}`] = false
  if (loaded) return
  loaded = true

  window.dataLayer = window.dataLayer || []
  // gtag.js leser selve arguments-objektet; en vanlig liste blir ignorert.
  function gtag() { window.dataLayer.push(arguments) }
  gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  })
  gtag('js', new Date())
  gtag('config', GA_ID, {
    allow_google_signals: false,
    cookie_expires: CONSENT_DAYS * 24 * 60 * 60,
  })

  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`
  document.head.appendChild(script)
}

// Stopper målingen og sletter kapslene når samtykket trekkes tilbake.
export function stopAnalytics() {
  window[`ga-disable-${GA_ID}`] = true
  for (const name of analyticsCookieNames(document.cookie)) {
    const expired = `${name}=; path=/; max-age=0`
    document.cookie = expired
    for (const domain of cookieDomains(window.location.hostname)) {
      document.cookie = `${expired}; domain=${domain}`
    }
  }
}

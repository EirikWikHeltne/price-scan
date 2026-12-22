// Siden henter bare fra seg selv, så alt annet kan sperres. 'unsafe-inline'
// må til for Next.js sine egne oppstartsskript og for style-attributter.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ')

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async headers() {
    const headers = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ]
    // Forhåndsvisningene på Vercel legger inn sin egen kommentarverktøylinje
    // fra vercel.live, som en streng CSP ville blokkert.
    if (process.env.VERCEL_ENV !== 'preview') headers.push({ key: 'Content-Security-Policy', value: csp })
    return [{ source: '/:path*', headers }]
  },
}
module.exports = nextConfig

import nextVitals from 'eslint-config-next/core-web-vitals'

const config = [
  ...nextVitals,
  // Uten TypeScript er det bare lint som fanger et navn som ikke finnes.
  { rules: { 'no-undef': 'error', 'no-unused-vars': 'warn' } },
  { ignores: ['.next/**', 'node_modules/**'] },
]
export default config

'use client'
import { useSyncExternalStore } from 'react'
import { CONSENT_KEY, parseConsent, serializeConsent } from './consent'

const listeners = new Set()
let reopened = false
// Brukes når nettleseren nekter lagring, så valget likevel gjelder på siden.
let memory = null

function read() {
  try {
    return window.localStorage.getItem(CONSENT_KEY) ?? memory
  } catch {
    return memory
  }
}

function subscribe(listener) {
  listeners.add(listener)
  // Et valg i én fane skal også gjelde i de andre.
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

const notify = () => listeners.forEach(listener => listener())

export function saveConsent(valg) {
  memory = serializeConsent(valg)
  try { window.localStorage.setItem(CONSENT_KEY, memory) } catch { /* se memory */ }
  reopened = false
  notify()
}

export function reopenConsent() {
  reopened = true
  notify()
}

// consent: 'ja' | 'nei' | null, eller undefined før siden er klar i nettleseren.
export function useConsent() {
  const consent = useSyncExternalStore(subscribe, () => parseConsent(read()), () => undefined)
  const isReopened = useSyncExternalStore(subscribe, () => reopened, () => false)
  return { consent, reopened: isReopened }
}

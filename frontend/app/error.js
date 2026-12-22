'use client'
import { useEffect } from 'react'
import Message from '@/components/Message'

export default function GlobalError({ error, reset }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="app">
      <Message error title="Siden kunne ikke vises" action={{ label: 'Prøv igjen', onClick: () => reset() }}>
        En uventet feil oppstod. Last siden på nytt hvis det skjer igjen.
      </Message>
    </div>
  )
}

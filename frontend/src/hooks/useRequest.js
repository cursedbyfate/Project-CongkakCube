import { useCallback, useRef, useState } from 'react'

export function useRequest() {
  const inFlightRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const clearStatus = useCallback(() => {
    setError('')
    setMessage('')
  }, [])

  const run = useCallback(async (action, { successMessage = '', errorPrefix = '' } = {}) => {
    if (inFlightRef.current) {
      return { skipped: true, ok: false, data: null }
    }

    inFlightRef.current = true
    setBusy(true)
    setError('')
    setMessage('')

    try {
      const data = await action()
      if (successMessage) {
        setMessage(successMessage)
      }
      return { skipped: false, ok: true, data }
    } catch (err) {
      const base = err instanceof Error ? err.message : 'Something went wrong'
      setError(errorPrefix ? `${errorPrefix}: ${base}` : base)
      return { skipped: false, ok: false, data: null, error: err }
    } finally {
      inFlightRef.current = false
      setBusy(false)
    }
  }, [])

  return {
    busy,
    error,
    message,
    setError,
    setMessage,
    clearStatus,
    run,
  }
}
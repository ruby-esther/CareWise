import { useState, useEffect, useRef, useCallback } from 'react'

export function useVoiceInput({ onResult, onError } = {}) {
  const [listening, setListening] = useState(false)
  const [supported, setSupported] = useState(false)
  const [transcript, setTranscript] = useState('')
  const recRef = useRef(null)

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (SpeechRecognition) {
      setSupported(true)
      const rec = new SpeechRecognition()
      rec.continuous = false
      rec.interimResults = true
      rec.lang = 'en-US'

      rec.onresult = (e) => {
        const t = Array.from(e.results)
          .map(r => r[0].transcript)
          .join('')
        setTranscript(t)
        if (e.results[0].isFinal) {
          onResult?.(t)
          setListening(false)
        }
      }
      rec.onerror = (e) => {
        setListening(false)
        onError?.(e.error)
      }
      rec.onend = () => setListening(false)
      recRef.current = rec
    }
  }, [])

  const startListening = useCallback(() => {
    if (!recRef.current) return
    setTranscript('')
    setListening(true)
    recRef.current.start()
  }, [])

  const stopListening = useCallback(() => {
    recRef.current?.stop()
    setListening(false)
  }, [])

  return { listening, supported, transcript, startListening, stopListening }
}

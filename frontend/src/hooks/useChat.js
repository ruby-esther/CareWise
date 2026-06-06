import { useState, useCallback, useRef } from 'react'
import api from '../utils/api'

/**
 * useChat — manages session state, message sending, and structured results.
 * Separates all API concerns from ChatPage rendering logic.
 */
export function useChat() {
  const [sessionId, setSessionId]           = useState(null)
  const [messages, setMessages]             = useState([])
  const [session, setSession]               = useState(null)
  const [sending, setSending]               = useState(false)
  const [latestStructured, setLatestStructured] = useState(null)
  const [error, setError]                   = useState(null)
  const abortRef                            = useRef(null)

  const startSession = useCallback(async () => {
    setError(null)
    try {
      const { data } = await api.post('/chat/start')
      setSessionId(data.sessionId)
      setSession(null)
      setLatestStructured(null)
      setMessages([{
        role: 'assistant',
        content: data.message,
        timestamp: new Date().toISOString()
      }])
      return data.sessionId
    } catch (err) {
      setError(err.message)
      throw err
    }
  }, [])

  const loadSession = useCallback(async (id) => {
    try {
      const { data } = await api.get(`/chat/session/${id}`)
      setSessionId(id)
      setSession(data)
      setMessages(data.history || [])
      if (data.prediction && data.explanation) {
        setLatestStructured({ prediction: data.prediction, explanation: data.explanation })
      } else {
        setLatestStructured(null)
      }
    } catch (err) {
      setError(err.message)
    }
  }, [])

  const sendMessage = useCallback(async (text) => {
    if (!text?.trim() || !sessionId || sending) return
    setError(null)
    setSending(true)

    const userMsg = { role: 'user', content: text, timestamp: new Date().toISOString() }
    setMessages(prev => [...prev, userMsg])

    try {
      const { data } = await api.post('/chat/message', { sessionId, text })

      setMessages(prev => [...prev, {
        role: 'assistant',
        content: data.message,
        timestamp: new Date().toISOString(),
        llmSource: data.llmSource,
        action: data.action
      }])

      if (data.structured?.prediction) {
        setLatestStructured({
          prediction: data.structured.prediction,
          explanation: data.structured.explanation,
          symptoms: data.structured.symptoms
        })
      }

      if (data.session) setSession(data.session)
      return data

    } catch (err) {
      setError(err.message)
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `Something went wrong: ${err.message}. Please try again.`,
        timestamp: new Date().toISOString(),
        isError: true
      }])
    } finally {
      setSending(false)
    }
  }, [sessionId, sending])

  const reset = useCallback(() => {
    setSessionId(null)
    setMessages([])
    setSession(null)
    setLatestStructured(null)
    setError(null)
    setSending(false)
  }, [])

  const isComplete = session?.status === 'completed'
  const symptoms   = session?.symptoms || []
  const negated    = session?.negatedSymptoms || []

  return {
    sessionId, messages, session, sending,
    latestStructured, error, isComplete,
    symptoms, negated,
    startSession, loadSession, sendMessage, reset
  }
}

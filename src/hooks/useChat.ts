import { useState, useRef, useCallback } from 'react'
import type { Message } from '../types/chat'
import { sendChat } from '../api/chat'

export interface UseChatReturn {
    messages: Message[]
    loading: boolean
    error: string | null
    send: (text: string) => void
    stop: () => void
    reset: () => void
}

export function useChat(): UseChatReturn {
    const [messages, setMessages] = useState<Message[]>([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const abortRef = useRef<AbortController | null>(null)

    const genId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

    const send = useCallback((text: string) => {
        const trimmed = text.trim()
        if (!trimmed || loading) return
        setError(null)

        const userMsg: Message = {
            id: genId(),
            role: 'user',
            content: trimmed,
        }

        const assistantMsg: Message = {
            id: genId(),
            role: 'assistant',
            content: '',
        }

        setMessages(prev => [...prev, userMsg, assistantMsg])

        const history = [...messages, userMsg].map(({ role, content }) => ({ role, content }))

        const controller = new AbortController()
        abortRef.current = controller

        setLoading(true)

        sendChat(history, {
            signal: controller.signal,
            onDelta(chunk) {
                setMessages(prev =>
                    prev.map(msg => {
                        if (msg.id === assistantMsg.id) {
                            return { ...msg, content: msg.content + chunk }
                        }
                        return msg
                    })
                )
            },
            onError(err: string) {
                setError(err)
            },
        }).finally(() => {
            setLoading(false)
            abortRef.current = null
        })
    }, [messages, loading])

    const stop = useCallback(() => {
        abortRef.current?.abort()
    }, [])

    const reset = useCallback(() => {
        abortRef.current?.abort()
        setMessages([])
        setLoading(false)
        setError(null)
    }, [])

    return { messages, loading, error, send, stop, reset }
}

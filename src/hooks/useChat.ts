import { useState, useRef, useCallback, useEffect } from 'react'
import type { Message } from '../types/chat'
import type { Conversation } from '../types/conversation'
import { sendChat } from '../api/chat'
import { updateConversation } from '../db'

export interface UseChatReturn {
    messages: Message[]
    loading: boolean
    error: string | null
    send: (text: string) => void
    stop: () => void
    reset: () => void
}

export function useChat(
    conversation: Conversation | null,
    syncConversation: (conv: Conversation) => void
): UseChatReturn {
    const [messages, setMessages] = useState<Message[]>(() => conversation?.messages ?? [])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const abortRef = useRef<AbortController | null>(null)

    const genId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

    // 持久化：写库 + 回写内存，保证「单一数据源」双写一致（切换/刷新都不丢）
    // 只在真正发消息/清空时调用，不在挂载/浏览时调用，避免误刷 updatedAt
    const persist = useCallback(
        async (updates: Partial<Omit<Conversation, 'id'>>) => {
            if (!conversation) return
            const updated = await updateConversation(conversation.id, updates)
            if (updated) syncConversation(updated)
        },
        [conversation, syncConversation]
    )

    // ===== 卸载（含切换会话触发 key 重挂载）时中止旧请求 =====
    // 会话切换时的状态重置由 App 层的 key 重挂载完成，无需在 effect 中同步 setState
    useEffect(() => {
        return () => {
            abortRef.current?.abort()
            abortRef.current = null
        }
    }, [])

    const send = useCallback((text: string) => {
        const trimmed = text.trim()
        if (!trimmed || loading || !conversation) return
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

        if (!conversation.title || conversation.title === '新对话') {
            const title = trimmed.slice(0, 20) + (trimmed.length > 20 ? '...' : '')
            persist({ title })
        }

        // 组装发送给 API 的 history：system prompt 在最前面
        const systemMsg = conversation.systemPrompt
            ? [{ role: 'system' as const, content: conversation.systemPrompt }]
            : []
        const history = [
            ...systemMsg,
            ...messages.map(({ role, content }) => ({ role, content })),
            { role: 'user' as const, content: trimmed },
        ]

        const controller = new AbortController()
        abortRef.current = controller

        setLoading(true)

        let assistantText = ''
        sendChat(history, {
            signal: controller.signal,
            onDelta(chunk) {
                assistantText += chunk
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
            // 流结束（含中断）后一次性写回最终消息；不在挂载/浏览时写库，避免误刷 updatedAt
            const finalMessages: Message[] = [
                ...messages,
                userMsg,
                { ...assistantMsg, content: assistantText },
            ]
            persist({ messages: finalMessages })
        })
    }, [messages, loading, conversation, persist])

    const stop = useCallback(() => {
        abortRef.current?.abort()
    }, [])

    const reset = useCallback(() => {
        abortRef.current?.abort()
        setMessages([])
        setLoading(false)
        setError(null)
        persist({ messages: [] })
    }, [persist])

    return { messages, loading, error, send, stop, reset }
}

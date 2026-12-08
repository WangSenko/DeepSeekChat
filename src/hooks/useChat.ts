import { useState, useRef, useCallback, useEffect } from 'react'
import type { Message } from '../types/chat'
import type { Conversation } from '../types/conversation'
import type { ChatSettings } from './useSettings'
import { sendChat } from '../api/chat'
import { updateConversation } from '../db'

export interface UseChatReturn {
    messages: Message[]
    loading: boolean
    error: string | null
    send: (text: string) => void
    /** settingsOverride：单次请求覆盖全局设置（如截断后「清空 max_tokens 并重发」） */
    regenerate: (assistantMsgId: string, settingsOverride?: Partial<ChatSettings>) => void
    resendFrom: (userMsgId: string, newText: string) => void
    stop: () => void
    reset: () => void
}

const genId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`

export function useChat(
    conversation: Conversation | null,
    syncConversation: (conv: Conversation) => void,
    settings: ChatSettings,
): UseChatReturn {
    const [messages, setMessages] = useState<Message[]>(() => conversation?.messages ?? [])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const abortRef = useRef<AbortController | null>(null)
    // 用 ref 存 settings：避免每次 settings 变化都重建 send/regenerate/resendFrom 等 useCallback，
    // 保证流式过程中读到最新设置又不打破依赖稳定性
    const settingsRef = useRef(settings)
    useEffect(() => {
        settingsRef.current = settings
    }, [settings])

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

    // 组装 history：system prompt 在最前面
    const buildHistory = useCallback(
        (base: Message[]) => {
            const systemMsg = conversation?.systemPrompt
                ? [{ role: 'system' as const, content: conversation.systemPrompt }]
                : []
            return [
                ...systemMsg,
                ...base.map(({ role, content }) => ({ role, content })),
            ]
        },
        [conversation]
    )

    // 流式内核：send / regenerate / resendFrom 共用，仅历史组装策略不同
    const runStream = useCallback(
        (
            history: Array<Pick<Message, 'role' | 'content'>>,
            nextMessages: Message[],
            assistantMsgId: string,
            settingsOverride?: Partial<ChatSettings>,
        ) => {
            setMessages(nextMessages)

            const controller = new AbortController()
            abortRef.current = controller
            setLoading(true)
            setError(null)

            let assistantText = ''
            let assistantReasoning = ''
            let truncated = false
            // void：流式请求不阻塞 UI，中止/错误已在 onDone/onError/finally 内部消化
            void sendChat(history, {
                signal: controller.signal,
                settings: { ...settingsRef.current, ...settingsOverride },
                onDelta(chunk) {
                    assistantText += chunk
                    setMessages(prev =>
                        prev.map(msg => {
                            if (msg.id === assistantMsgId) {
                                return { ...msg, content: msg.content + chunk }
                            }
                            return msg
                        })
                    )
                },
                // reasoner 模型的思考过程：与正文分开累积，避免污染 content
                onReasoning(chunk) {
                    assistantReasoning += chunk
                    setMessages(prev =>
                        prev.map(msg => {
                            if (msg.id === assistantMsgId) {
                                return { ...msg, reasoning: (msg.reasoning ?? '') + chunk }
                            }
                            return msg
                        })
                    )
                },
                onError(err: string) {
                    setError(err)
                },
                // 上游终止态：'length' = max_tokens 预算耗尽（reasoner 的思考也计入），
                // 内容有效但不完整 → 打截断标记并即时反映到 UI，随消息持久化
                onDone(finishReason: string | null) {
                    if (finishReason !== 'length') return
                    truncated = true
                    setMessages(prev =>
                        prev.map(msg => {
                            if (msg.id === assistantMsgId) {
                                return { ...msg, truncated: true }
                            }
                            return msg
                        })
                    )
                },
            }).finally(() => {
                setLoading(false)
                abortRef.current = null
                // 流结束（含中断）后一次性写回最终消息（含 reasoning / 截断标记）
                const finalMessages = nextMessages.map(msg => {
                    if (msg.id !== assistantMsgId) return msg
                    const next: Message = { ...msg, content: assistantText }
                    if (assistantReasoning) next.reasoning = assistantReasoning
                    if (truncated) next.truncated = true
                    return next
                })
                void persist({ messages: finalMessages })
            })
        },
        [persist]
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

        if (!conversation.title || conversation.title === '新对话') {
            const title = trimmed.slice(0, 20) + (trimmed.length > 20 ? '...' : '')
            void persist({ title })
        }

        runStream(
            [...buildHistory(messages), { role: 'user' as const, content: trimmed }],
            [...messages, userMsg, assistantMsg],
            assistantMsg.id,
        )
    }, [messages, loading, conversation, persist, buildHistory, runStream])

    // 重新生成：截断至该 assistant 前的 user 消息（含），丢弃旧回复后重发
    const regenerate = useCallback((assistantMsgId: string, settingsOverride?: Partial<ChatSettings>) => {
        if (loading || !conversation) return
        const idx = messages.findIndex(m => m.id === assistantMsgId && m.role === 'assistant')
        if (idx <= 0) return
        if (messages[idx - 1].role !== 'user') return

        const base = messages.slice(0, idx)
        const assistantMsg: Message = { id: genId(), role: 'assistant', content: '' }
        runStream(buildHistory(base), [...base, assistantMsg], assistantMsg.id, settingsOverride)
    }, [messages, loading, conversation, buildHistory, runStream])

    // 编辑重发：替换该 user 消息内容并截断其后全部消息，重新请求
    const resendFrom = useCallback((userMsgId: string, newText: string) => {
        const trimmed = newText.trim()
        if (!trimmed || loading || !conversation) return
        const idx = messages.findIndex(m => m.id === userMsgId && m.role === 'user')
        if (idx < 0) return

        const base = [
            ...messages.slice(0, idx),
            { ...messages[idx], content: trimmed },
        ]
        const assistantMsg: Message = { id: genId(), role: 'assistant', content: '' }
        runStream(buildHistory(base), [...base, assistantMsg], assistantMsg.id)
    }, [messages, loading, conversation, buildHistory, runStream])

    const stop = useCallback(() => {
        abortRef.current?.abort()
    }, [])

    const reset = useCallback(() => {
        abortRef.current?.abort()
        setMessages([])
        setLoading(false)
        setError(null)
        void persist({ messages: [] })
    }, [persist])

    return { messages, loading, error, send, regenerate, resendFrom, stop, reset }
}

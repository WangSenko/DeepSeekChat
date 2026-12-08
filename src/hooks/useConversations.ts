import { useState, useEffect, useCallback } from 'react'
import type { Conversation } from '../types/conversation'

import {
    getAllConversations,
    createConversation,
    updateConversation,
    deleteConversation as dbDelete
} from '../db'

export interface UseConversationsReturn {
    conversations: Conversation[]
    currentId: string | null
    currentConversation: Conversation | null
    loading: boolean
    selectConversation: (id: string) => void
    createNew: (systemPrompt?: string) => Promise<void>
    removeConversation: (id: string) => Promise<void>
    renameConversation: (id: string, title: string) => Promise<void>
    syncConversation: (conv: Conversation) => void
}

const useConversations = (): UseConversationsReturn => {

    const [conversations, setConversations] = useState<Conversation[]>([])
    const [currentId, setCurrentId] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        // void：effect 回调不能返回 Promise，读取失败时由 setLoading 保底
        void (async () => {
            const all = await getAllConversations()
            // 库为空时不自动创建：创建统一走「选择角色」流程，UI 展示空状态引导
            setConversations(all)
            setCurrentId(all[0]?.id ?? null)
            setLoading(false)
        })()
    }, [])

    const currentConversation = conversations.find((c) => c.id === currentId) ?? null

    const selectConversation = useCallback((id: string) => {
        setCurrentId(id)
    }, [])

    const createNew = useCallback(async (systemPrompt?: string) => {
        const conv = await createConversation('新会话', systemPrompt)
        setConversations(prev => [conv, ...prev])
        setCurrentId(conv.id)
    }, [])

    const removeConversation = useCallback(async (id: string) => {
        await dbDelete(id)
        const next = conversations.filter(c => c.id !== id)
        setConversations(next)
        // 删的是当前选中项时切到列表首个；列表删空则 currentId 置空，由空状态接管
        if (currentId === id) {
            setCurrentId(next[0]?.id ?? null)
        }
    }, [conversations, currentId])

    const renameConversation = useCallback(async (id: string, title: string) => {
        await updateConversation(id, { title })
        setConversations(prev => prev.map(c => c.id === id ? { ...c, title } : c))
    }, [])

    // 用 db 返回的最新会话对象整体替换内存中的对应项，
    // 保证 useChat 写库后内存同步（切换会话重挂载时读到的是最新消息）
    const syncConversation = useCallback((conv: Conversation) => {
        setConversations(prev => prev.map(c => (c.id === conv.id ? conv : c)))
    }, [])

    return {
        conversations,
        currentId,
        currentConversation,
        loading,
        selectConversation,
        createNew,
        removeConversation,
        renameConversation,
        syncConversation
    }
}

export default useConversations

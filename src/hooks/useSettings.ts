import { useState, useCallback } from 'react'

// Feature C 需要的模型/温度/max_tokens 也放在这里，本期先落存储层，
// 保持默认值等价于「不改动现状」：model=deepseek-chat、temperature=1.0、
// maxTokens=null（不限）。
// 草稿保留改为「始终按会话独立保留」（无全局开关），
// 因此 ChatSettings 不再包含 keepDrafts 字段。
export type ChatModel = 'deepseek-chat' | 'deepseek-reasoner'

export interface ChatSettings {
    model: ChatModel
    temperature: number
    maxTokens: number | null
}

export const DEFAULT_SETTINGS: ChatSettings = {
    model: 'deepseek-chat',
    temperature: 1.0,
    maxTokens: null,
}

const SETTINGS_KEY = 'deepseek-chat-settings'
const DRAFTS_KEY = 'deepseek-chat-drafts'

// localStorage 读写做 try/catch 兜底：隐私模式或存储损坏时降级为默认值，
// 避免因单个字段解析失败整个应用无法启动
function readSettings(): ChatSettings {
    try {
        const raw = localStorage.getItem(SETTINGS_KEY)
        if (!raw) return DEFAULT_SETTINGS
        const parsed = JSON.parse(raw) as Partial<ChatSettings> | null
        if (!parsed || typeof parsed !== 'object') return DEFAULT_SETTINGS
        return { ...DEFAULT_SETTINGS, ...parsed }
    } catch {
        return DEFAULT_SETTINGS
    }
}

function writeSettings(next: ChatSettings): void {
    try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(next))
    } catch {
        // 写失败静默：内存态仍生效，刷新后回落默认值
    }
}

function readDrafts(): Record<string, string> {
    try {
        const raw = localStorage.getItem(DRAFTS_KEY)
        if (!raw) return {}
        const parsed = JSON.parse(raw) as unknown
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
        // 过滤掉非字符串值，防止历史脏数据污染 ChatInput
        const result: Record<string, string> = {}
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
            if (typeof v === 'string') result[k] = v
        }
        return result
    } catch {
        return {}
    }
}

function writeDrafts(drafts: Record<string, string>): void {
    try {
        localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts))
    } catch {
        // 同上：草稿丢失可接受，不影响主流程
    }
}

export interface UseSettingsReturn {
    settings: ChatSettings
    updateSettings: (patch: Partial<ChatSettings>) => void
    getDraft: (convId: string) => string
    setDraft: (convId: string, text: string) => void
    clearDraft: (convId: string) => void
}

// 全局设置 + 草稿存储：settings 走 React state（订阅式，UI 即时响应），
// drafts 走命令式读写（只在挂载/输入/发送时访问，无需订阅）
export function useSettings(): UseSettingsReturn {
    const [settings, setSettings] = useState<ChatSettings>(() => readSettings())

    const updateSettings = useCallback((patch: Partial<ChatSettings>) => {
        setSettings(prev => {
            const next = { ...prev, ...patch }
            writeSettings(next)
            return next
        })
    }, [])

    const getDraft = useCallback((convId: string): string => {
        return readDrafts()[convId] ?? ''
    }, [])

    const setDraft = useCallback((convId: string, text: string) => {
        const drafts = readDrafts()
        if (!text) {
            // 空串等价于清除，避免 drafts 表堆积无意义的空条目
            if (!(convId in drafts)) return
            delete drafts[convId]
        } else {
            if (drafts[convId] === text) return
            drafts[convId] = text
        }
        writeDrafts(drafts)
    }, [])

    const clearDraft = useCallback((convId: string) => {
        const drafts = readDrafts()
        if (!(convId in drafts)) return
        delete drafts[convId]
        writeDrafts(drafts)
    }, [])

    return { settings, updateSettings, getDraft, setDraft, clearDraft }
}

export default useSettings

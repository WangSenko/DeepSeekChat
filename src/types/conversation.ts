import type { Message } from './chat'

export interface Conversation {
    id: string
    title: string
    messages: Message[]
    /** 每个会话独立的 System Prompt，可选，向后兼容旧数据 */
    systemPrompt?: string
    createdAt: number
    updatedAt: number
}

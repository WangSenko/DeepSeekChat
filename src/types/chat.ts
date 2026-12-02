import type { ChatModel } from '../hooks/useSettings'

export type Role = 'system' | 'user' | 'assistant'

export interface Message {
    id: string
    role: Role
    content: string
    /** 仅 reasoner 模型使用：思考过程原文，与 content 分开存储与渲染 */
    reasoning?: string
    /** 截断标记：上游以 finish_reason='length' 结束（max_tokens 预算耗尽），内容不完整 */
    truncated?: boolean
}

export interface ChatRequestPayload {
    messages: Array<Pick<Message, 'role' | 'content'>>
    // Feature C：可选运行时参数，缺省时后端使用上游默认
    model?: ChatModel
    temperature?: number
    /** null = 不限；后端不会把 null 透传给上游 */
    max_tokens?: number | null
}

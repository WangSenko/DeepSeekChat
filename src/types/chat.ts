export type Role = 'system' | 'user' | 'assistant'
export interface Message {
    id: string
    role: Role
    content: string
}

export interface ChatRequestPayload {
    messages: Array<Pick<Message, 'role' | 'content'>>
}
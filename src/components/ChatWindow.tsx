import { useEffect, useRef } from 'react'
import type { Message } from '../types/chat'
import MessageBubble from './MessageBubble'

interface ChatWindowProps {
  messages: Message[]
  /** 流式期间禁用气泡上的编辑/重新生成 */
  loading?: boolean
  onRegenerate?: (id: string) => void
  onResend?: (id: string, newText: string) => void
  onTruncatedResend?: (id: string) => void
}

const ChatWindow = ({ messages, loading, onRegenerate, onResend, onTruncatedResend }: ChatWindowProps) => {

    const bottomRef = useRef<HTMLDivElement>(null)

    // 仅最后一条 assistant 消息允许重新生成
    const lastAssistantId = [...messages].reverse().find(m => m.role === 'assistant')?.id

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages])

    if (!messages.length) {
        return (
            <div className="chat-window">
                <div className="chat-empty">
                    <p>发送一条消息，开始对话</p>
                </div>
            </div>
        )
    }

    return (
        <div className="chat-window">
            {messages.map(msg => (
                <MessageBubble
                    key={msg.id}
                    message={msg}
                    isLastAssistant={msg.id === lastAssistantId}
                    actionsDisabled={loading}
                    onRegenerate={onRegenerate}
                    onResend={onResend}
                    onTruncatedResend={onTruncatedResend}
                />
            ))}
            {/* 这个空 div 是滚动锚点 */}
            <div ref={bottomRef} />
        </div>
    )
}

export default ChatWindow

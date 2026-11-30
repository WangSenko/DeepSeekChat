import { useEffect, useRef } from 'react'
import type { Message } from '../types/chat'
import MessageBubble from './MessageBubble'

interface ChatWindowProps {
  messages: Message[]
}

const ChatWindow = ({ messages }: ChatWindowProps) => {

    const bottomRef = useRef<HTMLDivElement>(null)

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
                <MessageBubble key={msg.id} message={msg} />
            ))}
            {/* 这个空 div 是滚动锚点 */}
            <div ref={bottomRef} />
        </div>
    )
}

export default ChatWindow

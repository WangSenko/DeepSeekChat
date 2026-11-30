import type { Message } from '../types/chat'

interface MessageBubbleProps {
  message: Message
}

const MessageBubble = ({ message }: MessageBubbleProps) => {
    const { role, content } = message

    return (
        <div className={`bubble ${role}`}>
            {content ? (
                <div className="bubble-content">
                    {content}
                </div>
            ): (
                <span className="typing-dot" />
            )}
        </div>
    )
}

export default MessageBubble

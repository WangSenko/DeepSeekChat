import ReactMarkdown from 'react-markdown'
import type { Message } from '../types/chat'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import CodeBlock from './CodeBlock'

interface MessageBubbleProps {
  message: Message
}

const MessageBubble = ({ message }: MessageBubbleProps) => {
    const { role, content } = message

    return (
        <div className={`bubble ${role}`}>
            {content ? (
                <div className="bubble-content">
                    {role === 'assistant' ? (
                        <ReactMarkdown 
                            remarkPlugins={[remarkGfm]}
                            rehypePlugins={[rehypeHighlight]}
                            components={{ code: CodeBlock }}
                        >
                            {content}
                        </ReactMarkdown>
                    ) : (
                        content
                    )}
                </div>
            ): (
                <span className="typing-dot" />
            )}
        </div>
    )
}

export default MessageBubble

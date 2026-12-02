import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import type { Message } from '../types/chat'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import CodeBlock from './CodeBlock'
import MessageActions from './MessageActions'

interface MessageBubbleProps {
  message: Message
  isLastAssistant?: boolean
  /** 流式期间禁用编辑/重新生成 */
  actionsDisabled?: boolean
  onRegenerate?: (id: string) => void
  onResend?: (id: string, newText: string) => void
}

const MessageBubble = ({ message, isLastAssistant, actionsDisabled, onRegenerate, onResend }: MessageBubbleProps) => {
    const { role, content, reasoning } = message
    const [editing, setEditing] = useState(false)
    const [draft, setDraft] = useState(content)

    const startEdit = () => {
        setDraft(content)
        setEditing(true)
    }

    const confirmEdit = () => {
        setEditing(false)
        const trimmed = draft.trim()
        if (trimmed && trimmed !== content) onResend?.(message.id, trimmed)
    }

    const handleEditKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        // isComposing 检查：拼音输入法组字期间的回车不触发保存
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            confirmEdit()
        } else if (e.key === 'Escape') {
            setEditing(false)
        }
    }

    if (editing) {
        return (
            <div className={`bubble ${role}`}>
                <textarea
                    className="bubble-edit-input"
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    onKeyDown={handleEditKeyDown}
                    rows={Math.min(8, draft.split('\n').length + 1)}
                    autoFocus
                />
                <div className="bubble-edit-actions">
                    <button className="msg-action-btn" onClick={() => setEditing(false)}>
                        取消
                    </button>
                    <button className="msg-action-btn primary" onClick={confirmEdit}>
                        保存并重发
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className={`bubble ${role}`}>
            {/* Feature C：reasoner 模型的思考过程，默认折叠，Markdown 渲染复用 */}
            {role === 'assistant' && reasoning && (
                <details className="reasoning-block">
                    <summary>思考过程</summary>
                    <div className="reasoning-content">
                        <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            rehypePlugins={[rehypeHighlight]}
                            components={{ code: CodeBlock }}
                        >
                            {reasoning}
                        </ReactMarkdown>
                    </div>
                </details>
            )}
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
            {content && (
                <MessageActions
                    role={role}
                    copyText={content}
                    isLastAssistant={isLastAssistant}
                    disabled={actionsDisabled}
                    onRegenerate={onRegenerate ? () => onRegenerate(message.id) : undefined}
                    onEdit={role === 'user' && onResend ? startEdit : undefined}
                />
            )}
        </div>
    )
}

export default MessageBubble

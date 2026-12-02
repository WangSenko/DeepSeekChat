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
  /** 截断（finish_reason=length）后的救回出口：清空 max_tokens 并重发 */
  onTruncatedResend?: (id: string) => void
}

const MessageBubble = ({ message, isLastAssistant, actionsDisabled, onRegenerate, onResend, onTruncatedResend }: MessageBubbleProps) => {
    const { role, content, reasoning, truncated } = message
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
                /* 加载点只在流式期间显示：流结束后仍为空（截断/出错）时不再转圈，
                   截断场景由下方 truncated-tip 自解释，避免「空气泡 + 永久加载点」 */
                actionsDisabled ? <span className="typing-dot" /> : null
            )}
            {/* max_tokens 预算耗尽（finish_reason=length）：内容有效但不完整，显式告知 + 救回出口 */}
            {role === 'assistant' && truncated && (
                <div className="truncated-tip">
                    <span>本次回复因达到 max_tokens 被截断，内容可能不完整</span>
                    {isLastAssistant && onTruncatedResend && (
                        <button
                            className="msg-action-btn"
                            disabled={actionsDisabled}
                            onClick={() => onTruncatedResend(message.id)}
                        >
                            清空 max_tokens 并重发
                        </button>
                    )}
                </div>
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

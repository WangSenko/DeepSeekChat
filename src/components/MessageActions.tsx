import { useState } from 'react'
import type { Message } from '../types/chat'

interface MessageActionsProps {
    role: Message['role']
    copyText: string
    isLastAssistant?: boolean
    /** 流式期间禁用会发起请求的操作（编辑/重新生成），复制不受影响 */
    disabled?: boolean
    onRegenerate?: () => void
    onEdit?: () => void
}

const MessageActions = ({ role, copyText, isLastAssistant, disabled, onRegenerate, onEdit }: MessageActionsProps) => {
    const [copied, setCopied] = useState(false)

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(copyText)
        } catch {
            // 剪贴板 API 不可用（非安全上下文等）时回退：临时 textarea + execCommand
            const ta = document.createElement('textarea')
            ta.value = copyText
            document.body.appendChild(ta)
            ta.select()
            document.execCommand('copy')
            document.body.removeChild(ta)
        }
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
    }

    return (
        <div className="msg-actions">
            <button className="msg-action-btn" onClick={() => { void handleCopy() }}>
                {copied ? '已复制' : '复制'}
            </button>
            {role === 'user' && onEdit && (
                <button className="msg-action-btn" onClick={onEdit} disabled={disabled}>
                    编辑
                </button>
            )}
            {role === 'assistant' && isLastAssistant && onRegenerate && (
                <button className="msg-action-btn" onClick={onRegenerate} disabled={disabled}>
                    重新生成
                </button>
            )}
        </div>
    )
}

export default MessageActions

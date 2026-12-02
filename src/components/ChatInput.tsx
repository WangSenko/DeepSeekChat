import { useState } from 'react'
import type { KeyboardEvent } from 'react'

interface ChatInputProps {
    loading: boolean
    onSend: (text: string) => void
    onStop: () => void
    // 草稿保留（Feature B）：由外部按会话 id 提供初始值 + 订阅变更；
    // 未传时行为与旧版一致（内部纯 state）
    initialDraft?: string
    onDraftChange?: (text: string) => void
}

const ChatInput = ({ loading, onSend, onStop, initialDraft, onDraftChange }: ChatInputProps) => {
    // 惰性初始化：挂载时读一次草稿；后续外部切换会话依赖 key 重挂载完成（App 层已按 convId 绑定 key）
    const [value, setValue] = useState(() => initialDraft ?? '')

    const updateValue = (next: string) => {
        setValue(next)
        onDraftChange?.(next)
    }

    const handleSend = () => {
        const trimmed = value.trim()
        if (!trimmed || loading) return
        onSend(trimmed)
        // 发送成功后清空输入并同步清除草稿
        updateValue('')
    }

    const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            if(e.nativeEvent.isComposing) return
            e.preventDefault()
            handleSend()
        }
    }

    return (
        <div className='chat-input'>
            <textarea
                className='chat-input-textarea'
                value={value}
                onChange={e => updateValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder='输入消息，Enter 发送，Shift+Enter 换行'
                rows={1}
            />
            <button
                className='chat-input-btn'
                onClick={loading ? onStop : handleSend}
                disabled={!loading && !value.trim()}
            >
                {loading ? '停止' : '发送'}
            </button>
        </div>
    )
}

export default ChatInput

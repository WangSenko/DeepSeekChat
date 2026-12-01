import { useState } from 'react'
import type { KeyboardEvent } from 'react'

interface ChatInputProps {
    loading: boolean
    onSend: (text: string) => void
    onStop: () => void
}

const ChatInput = ({ loading, onSend, onStop }: ChatInputProps) => {
    const [value, setValue] = useState('')

    const handleSend = () => {
        const trimmed = value.trim()
        if (!trimmed || loading) return
        onSend(trimmed)
        setValue('')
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
                onChange={e => setValue(e.target.value)}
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

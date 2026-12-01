import { useState } from 'react'
import type { Conversation } from "../types/conversation"

interface SidebarItemProps {
    conversation: Conversation
    active: boolean
    onSelect: (id: string) => void
    onDelete: (id: string) => void
    onRename: (id: string, title: string) => void
}

const timeAgo = (timestamp: number) => {
    const diff = Date.now() - timestamp
    const minutes = Math.floor(diff / 60000)
    if (minutes < 1) return '刚刚'
    if (minutes < 60) return `${minutes}分钟前`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours}小时前`
    const days = Math.floor(hours / 24)
    if (days < 30) return `${days}天前`
    return new Date(timestamp).toLocaleDateString()
}

const SidebarItem = ({ conversation, active, onSelect, onDelete, onRename }: SidebarItemProps) => {
    const [editing, setEditing] = useState(false)
    const [editValue, setEditValue] = useState('')

    const { id, title, updatedAt } = conversation

    const handleDoubleClick = () => {
        setEditValue(title)
        setEditing(true)
    }

    const handleBlur = () => {
        setEditing(false)
        const trimmed = editValue.trim()
        if (trimmed && trimmed !== title) {
            onRename(id, trimmed)
        }
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.currentTarget.blur()
        }

        if (e.key === 'Escape') {
            setEditing(false)
        }
    }

    return (
        <div
            className={`sidebar-item ${active ? 'active' : ''}`}
            onClick={() => onSelect(id)}
        >
            <div className="sidebar-item-content">
                {editing ? (
                    <input
                        className="sidebar-item-input"
                        value={editValue}
                        onChange={e => setEditValue(e.target.value)}
                        onBlur={handleBlur}
                        onKeyDown={handleKeyDown}
                        autoFocus
                    />
                ) : (
                    <span
                        className="sidebar-item-title"
                        onDoubleClick={handleDoubleClick}
                    >
                        {title || '新对话'}
                    </span>
                )}
                <span className="sidebar-item-time">{timeAgo(updatedAt)}</span>
            </div>
            <button
                className="sidebar-item-delete"
                onClick={(e) => {
                    e.stopPropagation()  // 阻止冒泡，不触发切换会话
                    onDelete(id)
                }}
            >
                ×
            </button>
        </div>
    )
}

export default SidebarItem

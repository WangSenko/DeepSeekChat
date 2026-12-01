import type { Conversation } from '../types/conversation'
import SidebarItem from './SidebarItem'

interface SidebarProps {
    conversations: Conversation[]
    currentId: string | null
    onSelect: (id: string) => void
    onCreate: () => void
    onDelete: (id: string) => void
    onRename: (id: string, title: string) => void
}

const Sidebar = ({
    conversations,
    currentId,
    onSelect,
    onCreate,
    onDelete,
    onRename,
}: SidebarProps) => {
    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <button className="sidebar-new-btn" onClick={onCreate}>
                    + 新对话
                </button>
            </div>

            <div className="sidebar-list">
                {conversations.map(conv => (
                    <SidebarItem
                        key={conv.id}
                        conversation={conv}
                        active={conv.id === currentId}
                        onSelect={onSelect}
                        onDelete={onDelete}
                        onRename={onRename}
                    />
                ))}
            </div>
        </aside>
    )
}

export default Sidebar

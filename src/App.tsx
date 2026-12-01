
import { useChat } from './hooks/useChat'
import useConversations from './hooks/useConversations'
import ChatWindow from './components/ChatWindow'
import ChatInput from './components/ChatInput'
import Sidebar from './components/Sidebar'
import type { Conversation } from './types/conversation'
import './App.less'

// 抽出独立组件并用 key 绑定会话 id：切换会话时整体重挂载，
// 让 useChat 的 state 自然重新初始化（替代在 effect 中同步 setState 的重置写法）
function ChatPanel({
    conversation,
    syncConversation,
}: {
    conversation: Conversation | null
    syncConversation: (conv: Conversation) => void
}) {
    const { messages, loading, error, send, stop, reset } = useChat(conversation, syncConversation)
    return (
        <>
            <header className="app-header">
                <h1>{conversation?.title || 'DeepSeek Chat'}</h1>
                <button className="app-header-btn" onClick={reset}>
                    清空当前对话
                </button>
            </header>

            <main className="app-main">
                <ChatWindow messages={messages} />

                {error && (
                  <div className="error-banner">
                    {error}
                  </div>
                )}

                <ChatInput loading={loading} onSend={send} onStop={stop} />
            </main>
        </>
    )
}

function App() {
    const convHook = useConversations()

    if (convHook.loading) {
        return <div className="app-loading">加载中…</div>
    }

    return (
        <div className="app">
            <Sidebar
                conversations={convHook.conversations}
                currentId={convHook.currentId}
                onSelect={convHook.selectConversation}
                onCreate={convHook.createNew}
                onDelete={convHook.removeConversation}
                onRename={convHook.renameConversation}
            />
            <div className="app-content">
                <ChatPanel
                    key={convHook.currentId ?? 'empty'}
                    conversation={convHook.currentConversation}
                    syncConversation={convHook.syncConversation}
                />
            </div>
        </div>
    )
}

export default App


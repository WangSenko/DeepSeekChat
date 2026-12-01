
import { useState } from 'react'
import { useChat } from './hooks/useChat'
import useConversations from './hooks/useConversations'
import ChatWindow from './components/ChatWindow'
import ChatInput from './components/ChatInput'
import Sidebar from './components/Sidebar'
import SystemPromptEditor from './components/SystemPromptEditor'
import { PRESETS } from './constants/presets'
import type { Conversation } from './types/conversation'
import './App.less'

// 抽出独立组件并用 key 绑定会话 id：切换会话时整体重挂载，
// 让 useChat 的 state 自然重新初始化（替代在 effect 中同步 setState 的重置写法）
function ChatPanel({
    conversation,
    syncConversation,
}: {
    conversation: Conversation
    syncConversation: (conv: Conversation) => void
}) {
    const { messages, loading, error, send, stop, reset } = useChat(conversation, syncConversation)

    // 根据当前 systemPrompt 匹配预设名称，用于 chip 显示
    const activePresetLabel = conversation.systemPrompt
        ? (PRESETS.find(p => p.prompt === conversation.systemPrompt)?.label ?? '自定义')
        : null

    return (
        <>
            <header className="app-header">
                <h1>{conversation.title || 'DeepSeek Chat'}</h1>
                <span
                    className="role-chip"
                    title={conversation.systemPrompt ?? '该会话使用默认助手'}
                >
                    {activePresetLabel ?? '默认助手'}
                </span>
                <div className="app-header-actions">
                    <button className="app-header-btn" onClick={reset}>
                        清空当前对话
                    </button>
                </div>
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
    const [pickOpen, setPickOpen] = useState(false)

    if (convHook.loading) {
        return <div className="app-loading">加载中…</div>
    }

    return (
        <div className="app">
            <Sidebar
                conversations={convHook.conversations}
                currentId={convHook.currentId}
                onSelect={convHook.selectConversation}
                onCreate={() => setPickOpen(true)}
                onDelete={convHook.removeConversation}
                onRename={convHook.renameConversation}
            />
            <div className="app-content">
                {convHook.currentConversation ? (
                    <ChatPanel
                        key={convHook.currentConversation.id}
                        conversation={convHook.currentConversation}
                        syncConversation={convHook.syncConversation}
                    />
                ) : (
                    <div className="app-empty-state">
                        <p>暂无会话</p>
                        <button className="app-header-btn" onClick={() => setPickOpen(true)}>
                            + 新建会话
                        </button>
                    </div>
                )}
            </div>

            {pickOpen && (
                <SystemPromptEditor
                    initialPrompt=""
                    onSave={(prompt) => {
                        setPickOpen(false)
                        void convHook.createNew(prompt)
                    }}
                    onClose={() => setPickOpen(false)}
                />
            )}
        </div>
    )
}

export default App


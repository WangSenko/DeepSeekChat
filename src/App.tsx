
import { useCallback, useState } from 'react'
import { useChat } from './hooks/useChat'
import useConversations from './hooks/useConversations'
import useSettings from './hooks/useSettings'
import type { ChatSettings } from './hooks/useSettings'
import ChatWindow from './components/ChatWindow'
import ChatInput from './components/ChatInput'
import Sidebar from './components/Sidebar'
import SystemPromptEditor from './components/SystemPromptEditor'
import SettingsModal from './components/SettingsModal'
import { PRESETS } from './constants/presets'
import type { Conversation } from './types/conversation'
import './App.less'

// 抽出独立组件并用 key 绑定会话 id：切换会话时整体重挂载，
// 让 useChat 的 state 自然重新初始化（替代在 effect 中同步 setState 的重置写法）
function ChatPanel({
    conversation,
    syncConversation,
    settings,
    updateSettings,
    getDraft,
    setDraft,
    clearDraft,
    onOpenSettings,
}: {
    conversation: Conversation
    syncConversation: (conv: Conversation) => void
    settings: ChatSettings
    updateSettings: (patch: Partial<ChatSettings>) => void
    getDraft: (id: string) => string
    setDraft: (id: string, text: string) => void
    clearDraft: (id: string) => void
    onOpenSettings: () => void
}) {
    const { messages, loading, error, send, regenerate, resendFrom, stop, reset } = useChat(conversation, syncConversation, settings)

    // 根据当前 systemPrompt 匹配预设名称，用于 chip 显示
    const activePresetLabel = conversation.systemPrompt
        ? (PRESETS.find(p => p.prompt === conversation.systemPrompt)?.label ?? '自定义')
        : null

    // 草稿保留：始终按会话独立读写（无全局开关）；切换会话由 key 重挂载时惰性读回
    const initialDraft = getDraft(conversation.id)
    const handleDraftChange = useCallback(
        (text: string) => {
            setDraft(conversation.id, text)
        },
        [conversation.id, setDraft]
    )
    const handleReset = useCallback(() => {
        reset()
        // 清空当前会话时同步清除其草稿，避免遗留脏数据
        clearDraft(conversation.id)
    }, [reset, clearDraft, conversation.id])

    // 截断救回：清空全局 max_tokens（后续发送同步生效），并以不限额度重发该条
    // 本次请求走 settingsOverride，避免 updateSettings 状态尚未刷新时读到旧额度
    const handleTruncatedResend = useCallback((msgId: string) => {
        updateSettings({ maxTokens: null })
        regenerate(msgId, { maxTokens: null })
    }, [updateSettings, regenerate])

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
                    <button className="app-header-btn" onClick={onOpenSettings}>
                        设置
                    </button>
                    <button className="app-header-btn" onClick={handleReset}>
                        清空当前对话
                    </button>
                </div>
            </header>

            <main className="app-main">
                <ChatWindow
                    messages={messages}
                    loading={loading}
                    onRegenerate={regenerate}
                    onResend={resendFrom}
                    onTruncatedResend={handleTruncatedResend}
                />

                {error && (
                  <div className="error-banner">
                    {error}
                  </div>
                )}

                <ChatInput
                    loading={loading}
                    onSend={send}
                    onStop={stop}
                    initialDraft={initialDraft}
                    onDraftChange={handleDraftChange}
                />
            </main>
        </>
    )
}

function App() {
    const convHook = useConversations()
    const { settings, updateSettings, getDraft, setDraft, clearDraft } = useSettings()
    const [pickOpen, setPickOpen] = useState(false)
    const [settingsOpen, setSettingsOpen] = useState(false)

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
                onDelete={(id) => { void convHook.removeConversation(id) }}
                onRename={(id, title) => { void convHook.renameConversation(id, title) }}
            />
            <div className="app-content">
                {convHook.currentConversation ? (
                    <ChatPanel
                        key={convHook.currentConversation.id}
                        conversation={convHook.currentConversation}
                        syncConversation={convHook.syncConversation}
                        settings={settings}
                        updateSettings={updateSettings}
                        getDraft={getDraft}
                        setDraft={setDraft}
                        clearDraft={clearDraft}
                        onOpenSettings={() => setSettingsOpen(true)}
                    />
                ) : (
                    <div className="app-empty-state">
                        <p>暂无会话</p>
                        <div className="app-header-actions">
                            <button className="app-header-btn" onClick={() => setSettingsOpen(true)}>
                                设置
                            </button>
                            <button className="app-header-btn" onClick={() => setPickOpen(true)}>
                                + 新建会话
                            </button>
                        </div>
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

            {settingsOpen && (
                <SettingsModal
                    initial={settings}
                    onSave={(next) => updateSettings(next)}
                    onClose={() => setSettingsOpen(false)}
                />
            )}
        </div>
    )
}

export default App


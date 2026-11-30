
import { useChat } from './hooks/useChat'
import ChatWindow from './components/ChatWindow'
import ChatInput from './components/ChatInput'
import './App.less'

function App() {
    const { messages, loading, error, send, stop, reset } = useChat()
    return (
        <div className="app">
            <header className="app-header">
                <h1>DeepSeek Chat</h1>
                <button className="app-header-btn" onClick={reset}>
                    新对话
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
        </div>
    )
}

export default App

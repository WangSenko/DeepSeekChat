const BASE_URL = 'https://api.deepseek.com'
const MODEL = 'deepseek-chat'

export interface ChatMessage {
    role: 'system' | 'user' | 'assistant'
    content: string
}

const chatCompletion = async (
    messages: ChatMessage[],
    signal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> => {

    const apiKey = process.env.DEEPSEEK_API_KEY
    if (!apiKey) {
        throw new Error('DEEPSEEK_API_KEY is not set')
    }

    const res = await fetch(`${BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
        },
        body: JSON.stringify({
            model: MODEL,
            messages,
            stream: true,
        }),
        signal,
    })

    if (!res.ok) {
        const text = await res.text()
        throw new Error(`DeepSeek 返回错误 ${res.status}: ${text || res.statusText}`)
    }

    if (!res.body) {
        throw new Error('DeepSeek 返回了空响应')
    }

    return res.body
}

export { chatCompletion };
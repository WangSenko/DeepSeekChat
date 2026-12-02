const BASE_URL = 'https://api.deepseek.com'
const DEFAULT_MODEL: ChatModel = 'deepseek-chat'

export type ChatModel = 'deepseek-chat' | 'deepseek-reasoner'

export interface ChatMessage {
    role: 'system' | 'user' | 'assistant'
    content: string
}

// 运行时可选参数：路由层已完成校验，这里只做透传与「未传 = 不加字段」
export interface ChatCompletionOptions {
    model?: ChatModel
    temperature?: number
    /** null / undefined 表示不限，不下发 max_tokens 字段 */
    max_tokens?: number | null
}

const chatCompletion = async (
    messages: ChatMessage[],
    options: ChatCompletionOptions = {},
    signal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> => {

    const apiKey = process.env.DEEPSEEK_API_KEY
    if (!apiKey) {
        throw new Error('DEEPSEEK_API_KEY is not set')
    }

    // 按需拼装请求体：max_tokens 仅在拿到正整数时才下发，避免"null 覆盖上游默认"的歧义
    const requestBody: Record<string, unknown> = {
        model: options.model ?? DEFAULT_MODEL,
        messages,
        stream: true,
    }
    if (typeof options.temperature === 'number' && Number.isFinite(options.temperature)) {
        requestBody.temperature = options.temperature
    }
    if (typeof options.max_tokens === 'number' && Number.isInteger(options.max_tokens) && options.max_tokens > 0) {
        requestBody.max_tokens = options.max_tokens
    }

    const res = await fetch(`${BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'Accept': 'text/event-stream',
        },
        body: JSON.stringify(requestBody),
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

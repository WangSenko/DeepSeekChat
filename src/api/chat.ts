import type { ChatRequestPayload, Message } from '../types/chat'
import type { ChatSettings } from '../hooks/useSettings'

export interface SendChatOptions {
    signal?: AbortSignal
    /** Feature C：全局设置，透传到后端；未传时后端使用默认值 */
    settings?: ChatSettings
    onDelta: (chunk: string) => void
    /** Feature C：reasoner 模型的思考过程增量回调 */
    onReasoning?: (chunk: string) => void
    onDone?: () => void
    onError?: (message: string) => void
}

export async function sendChat(
    messages: Array<Pick<Message, 'role' | 'content'>>,
    { signal, settings, onDelta, onReasoning, onDone, onError }: SendChatOptions,
): Promise<void> {
    const payload: ChatRequestPayload = {
        messages: messages.map(({ role, content }) => ({ role, content })),
    }
    // 仅在字段有值时下发，避免用 undefined 覆盖后端的默认行为
    if (settings) {
        payload.model = settings.model
        payload.temperature = settings.temperature
        payload.max_tokens = settings.maxTokens
    }

    let res: Response
    try {
        res = await fetch('/api/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'text/event-stream',
            },
            body: JSON.stringify(payload),
            signal,
        })
    } catch (err) {
        if ((err as Error).name === 'AbortError') return 
        onError?.((err as Error).message || '网络请求失败')
        return
    }

    if (!res.ok || !res.body) {
        const text = await res.text().catch(() => '')
        onError?.(text || `HTTP ${res.status}`)
        return
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''

    try {
        while (true) {
            const { value, done } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true })

            const frames = buffer.split('\n\n')
            buffer = frames.pop() ?? ''

            for (const frame of frames) {
                if (!frame.trim()) continue
                const result = parseFrame(frame)

                if (result === 'done') {
                    onDone?.()
                    return
                }

                if (result === 'error') {
                    return
                }

                if (result && typeof result === 'object') {
                    if (result.content) onDelta(result.content)
                    if (result.reasoning) onReasoning?.(result.reasoning)
                }
            }
        }
        onDone?.()
    } catch(err) {
        if ((err as Error).name === 'AbortError') return
        onError?.((err as Error).message || '读取流失败')
    } finally {
        reader.releaseLock()
    }
}

/**
 * 解析单个 SSE 帧：
 * - `event: error` → 'error'
 * - `data: [DONE]` → 'done'
 * - 否则累积 delta.content 与 delta.reasoning_content 到 { content, reasoning }
 * - 完全无内容时返回 null（例如注释行 / 截断的 JSON）
 */
export const parseFrame = (
    frame: string,
): { content: string; reasoning: string } | 'done' | 'error' | null => {
    const lines = frame.split('\n')
    let content = ''
    let reasoning = ''
    for (const line of lines) {
        if (line.startsWith('event: error')) {
            return 'error'
        }

        if (!line.startsWith('data: ')) continue

        const data = line.slice(6) // 去掉 'data: ' 前缀

        if (data === '[DONE]') return 'done'

        try {
            const json = JSON.parse(data)
            const delta = json.choices?.[0]?.delta
            const c = delta?.content
            const r = delta?.reasoning_content
            if (typeof c === 'string') content += c
            if (typeof r === 'string') reasoning += r
        } catch {
            // 忽略无法解析的帧（如流式传输中被截断的 JSON），保留已累积内容
        }
    }

    if (!content && !reasoning) return null
    return { content, reasoning }
}

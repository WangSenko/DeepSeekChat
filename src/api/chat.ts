import type { ChatRequestPayload, Message } from '../types/chat'
import type { ChatSettings } from '../hooks/useSettings'

export interface SendChatOptions {
    signal?: AbortSignal
    /** Feature C：全局设置，透传到后端；未传时后端使用默认值 */
    settings?: ChatSettings
    onDelta: (chunk: string) => void
    /** Feature C：reasoner 模型的思考过程增量回调 */
    onReasoning?: (chunk: string) => void
    /** 流结束回调；finishReason 为上游终止态（'stop' 完整 / 'length' 被 max_tokens 截断等），未拿到时为 null */
    onDone?: (finishReason: string | null) => void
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
    // 上游终止态：末帧 choices[0].finish_reason；'length' 表示 max_tokens 预算耗尽（截断）
    let finishReason: string | null = null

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
                    onDone?.(finishReason)
                    return
                }

                if (result === 'error') {
                    return
                }

                if (result && typeof result === 'object') {
                    if (result.content) onDelta(result.content)
                    if (result.reasoning) onReasoning?.(result.reasoning)
                    if (result.finishReason) finishReason = result.finishReason
                }
            }
        }
        onDone?.(finishReason)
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
 * - 否则累积 delta.content 与 delta.reasoning_content，并提取 choices[0].finish_reason
 * - 三者皆无时返回 null（例如注释行 / 截断的 JSON）
 */
export interface ParsedFrame {
    content: string
    reasoning: string
    /** 上游终止态，仅末帧携带；流中间帧为 null */
    finishReason: string | null
}

/**
 * 上游 SSE 单帧 data 反序列化后的结构。
 * 只声明读取到的字段（上游还会带 id/model/usage 等），未知字段一律忽略；
 * 所有属性都可缺——流式帧、错误帧、被截断的 JSON 都可能只带其中一部分。
 */
interface StreamChunk {
    choices?: Array<{
        delta?: {
            content?: unknown
            reasoning_content?: unknown
        }
        finish_reason?: unknown
    }>
}

export const parseFrame = (
    frame: string,
): ParsedFrame | 'done' | 'error' | null => {
    const lines = frame.split('\n')
    let content = ''
    let reasoning = ''
    let finishReason: string | null = null
    for (const line of lines) {
        if (line.startsWith('event: error')) {
            return 'error'
        }

        if (!line.startsWith('data: ')) continue

        const data = line.slice(6) // 去掉 'data: ' 前缀

        if (data === '[DONE]') return 'done'

        try {
            const json = JSON.parse(data) as StreamChunk
            const delta = json.choices?.[0]?.delta
            const c = delta?.content
            const r = delta?.reasoning_content
            if (typeof c === 'string') content += c
            if (typeof r === 'string') reasoning += r
            // 终止态只在末帧出现（stop / length / content_filter …），是截断诊断的关键字段
            const fr = json.choices?.[0]?.finish_reason
            if (typeof fr === 'string' && fr) finishReason = fr
        } catch {
            // 忽略无法解析的帧（如流式传输中被截断的 JSON），保留已累积内容
        }
    }

    // 末帧可能 content 为空串但携带 finish_reason（如 reasoner 思考阶段被截断），不能当 null 丢弃
    if (!content && !reasoning && !finishReason) return null
    return { content, reasoning, finishReason }
}

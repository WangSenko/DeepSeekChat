import type { ChatRequestPayload, Message } from '../types/chat'

export interface SendChatOptions {
    signal?: AbortSignal
    onDelta: (chunk: string) => void
    onDone?: () => void
    onError?: (message: string) => void
}

export async function sendChat(
    messages: Array<Pick<Message, 'role' | 'content'>>,
    { signal, onDelta, onDone, onError }: SendChatOptions,
): Promise<void> {
    const payload: ChatRequestPayload = {
        messages: messages.map(({ role, content }) => ({ role, content })),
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

                if (typeof result === 'string') {
                    onDelta(result)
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

export const parseFrame = (frame: string): string | 'done' | 'error' | null => {
    const lines = frame.split('\n')
    let text = ''
    for (const line of lines) {
        if (line.startsWith('event: error')) {
            return 'error'
        }

        if (!line.startsWith('data: ')) continue

        const data = line.slice(6) // 去掉 'data: ' 前缀

        if (data === '[DONE]') return 'done'

        try {
            const json = JSON.parse(data)
            const content = json.choices?.[0]?.delta?.content
            if (content) text += content
        } catch {
            // 忽略无法解析的帧（如流式传输中被截断的 JSON），保留已累积的 text
        }
    }

    return text || null
}

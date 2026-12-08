import { Hono } from 'hono'
import { chatCompletion, type ChatMessage, type ChatModel } from '../services/deepseek.js'

const chatRoute = new Hono()

// 模型白名单：非白名单值一律 400，避免前端错误输入把上游 API 打崩
const ALLOWED_MODELS: readonly ChatModel[] = ['deepseek-chat', 'deepseek-reasoner']

chatRoute.post('/chat', async (c) => {

    c.req.raw.signal.addEventListener('abort', () => {
        console.log('[chat] 客户端断开连接')
    })

    let body: {
        messages?: unknown
        model?: unknown
        temperature?: unknown
        max_tokens?: unknown
    }
    try {
        body = await c.req.json()
    } catch {
        return c.json({ error: '请求体不是合法JSON' })
    }

    if (!isValidMessages(body.messages)) {
        return c.json({ error: 'messages 必须是非空数组，每项包含 role 和 content' }, 400)
    }

    // ===== 可选参数校验：字段缺省视为「不改动上游默认」，非法值一律 400 =====
    let model: ChatModel | undefined
    if (body.model !== undefined) {
        if (typeof body.model !== 'string' || !ALLOWED_MODELS.includes(body.model as ChatModel)) {
            return c.json({ error: 'model 必须是 deepseek-chat 或 deepseek-reasoner' }, 400)
        }
        model = body.model as ChatModel
    }

    let temperature: number | undefined
    if (body.temperature !== undefined && body.temperature !== null) {
        const t = body.temperature
        if (typeof t !== 'number' || !Number.isFinite(t) || t < 0 || t > 2) {
            return c.json({ error: 'temperature 必须是 0-2 之间的数字' }, 400)
        }
        temperature = t
    }

    let maxTokens: number | null | undefined
    if (body.max_tokens !== undefined) {
        if (body.max_tokens === null) {
            maxTokens = null
        } else {
            const m = body.max_tokens
            if (typeof m !== 'number' || !Number.isInteger(m) || m <= 0) {
                return c.json({ error: 'max_tokens 必须是正整数或 null' }, 400)
            }
            maxTokens = m
        }
    }

    try {
        const stream = await chatCompletion(
            body.messages,
            { model, temperature, max_tokens: maxTokens },
            c.req.raw.signal,
        )

        return c.body(stream, 200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive',
            'X-Accel-Buffering': 'no',
        })
    } catch (err) {
        const e = err as Error
        if (e.name === 'AbortError' || c.req.raw.signal.aborted) {
            console.log('[chat] 客户端中止了请求')
            return c.body(null, 204)
        }

        console.error('[chat] 上游错误:', e.message)
        const errorFrame = `event: error\ndata: ${JSON.stringify({ error: {message: e.message} })}\n\n`
        return c.body(errorFrame, 502, {
            'Content-Type': 'text/event-stream; charset=utf-8'
        })
    }
})

function isValidMessages(value: unknown): value is ChatMessage[] {
    if (!Array.isArray(value) || value.length === 0) return false
    // Array.isArray 只能窄化到 any[]，这里显式把元素当 unknown 逐字段校验
    return value.every((item: unknown): boolean => {
        if (typeof item !== 'object' || item === null) return false
        const { role, content } = item as Partial<ChatMessage>
        return (
            (role === 'system' || role === 'user' || role === 'assistant') &&
            typeof content === 'string'
        )
    })
}

export default chatRoute

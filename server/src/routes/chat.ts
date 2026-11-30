import { Hono } from 'hono'
import { chatCompletion, type ChatMessage } from '../services/deepseek'

const chatRoute = new Hono()

chatRoute.post('/chat', async (c) => {

    c.req.raw.signal.addEventListener('abort', () => {
        console.log('[chat] 客户端断开连接')
    })

    let body: {messages?: unknown}
    try {
        body = await c.req.json()
    } catch {
        return c.json({ error: '请求体不是合法JSON' })
    }

    if (!isValidMessages(body.messages)) {
        return c.json({ error: 'messages 必须是非空数组，每项包含 role 和 content' }, 400)
    }

    try {
        const stream = await chatCompletion(body.messages, c.req.raw.signal)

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
    return value.every(
        (m) => 
            typeof m === 'object' &&
            m !== null &&
            (m.role === 'system' || m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string'
    )
}

export default chatRoute
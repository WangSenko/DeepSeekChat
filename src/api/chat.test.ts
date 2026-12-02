import { describe, it, expect, vi, afterEach } from 'vitest'
import { TextEncoder as NodeTextEncoder, TextDecoder as NodeTextDecoder } from 'node:util'
import { parseFrame, sendChat } from './chat'

// jsdom 环境可能缺编解码全局：补上，保证 sendChat 的流解析可测
if (typeof globalThis.TextEncoder === 'undefined') vi.stubGlobal('TextEncoder', NodeTextEncoder)
if (typeof globalThis.TextDecoder === 'undefined') vi.stubGlobal('TextDecoder', NodeTextDecoder)

describe('parseFrame', () => {
  it('解析单个 delta 内容帧', () => {
    const frame = 'data: {"choices":[{"delta":{"content":"Hello"}}]}'
    expect(parseFrame(frame)).toEqual({ content: 'Hello', reasoning: '', finishReason: null })
  })

  it('累积同一帧内多个 data 行的内容', () => {
    const frame = [
      'data: {"choices":[{"delta":{"content":"foo"}}]}',
      'data: {"choices":[{"delta":{"content":"bar"}}]}',
    ].join('\n')
    expect(parseFrame(frame)).toEqual({ content: 'foobar', reasoning: '', finishReason: null })
  })

  it('识别 [DONE] 结束标记', () => {
    expect(parseFrame('data: [DONE]')).toBe('done')
  })

  it('遇到 error 事件立即返回 error', () => {
    const frame = 'event: error\ndata: {"message":"boom"}'
    expect(parseFrame(frame)).toBe('error')
  })

  it('忽略无法解析的 JSON（流式截断），返回 null', () => {
    expect(parseFrame('data: {"choices":[{"delta":')).toBeNull()
  })

  it('delta 无 content 字段时返回 null', () => {
    expect(parseFrame('data: {"choices":[{"delta":{}}]}')).toBeNull()
  })

  it('忽略非 data: 开头的行（如注释行）', () => {
    const frame = ': keep-alive\ndata: {"choices":[{"delta":{"content":"ok"}}]}'
    expect(parseFrame(frame)).toEqual({ content: 'ok', reasoning: '', finishReason: null })
  })

  it('解析 reasoning_content 到 reasoning 字段', () => {
    const frame = 'data: {"choices":[{"delta":{"reasoning_content":"思考中"}}]}'
    expect(parseFrame(frame)).toEqual({ content: '', reasoning: '思考中', finishReason: null })
  })

  it('同时解析 content 与 reasoning_content', () => {
    const frame = 'data: {"choices":[{"delta":{"content":"ans","reasoning_content":"think"}}]}'
    expect(parseFrame(frame)).toEqual({ content: 'ans', reasoning: 'think', finishReason: null })
  })

  it('累积多行中的 reasoning_content', () => {
    const frame = [
      'data: {"choices":[{"delta":{"reasoning_content":"a"}}]}',
      'data: {"choices":[{"delta":{"reasoning_content":"b"}}]}',
      'data: {"choices":[{"delta":{"content":"c"}}]}',
    ].join('\n')
    expect(parseFrame(frame)).toEqual({ content: 'c', reasoning: 'ab', finishReason: null })
  })

  it('解析末帧 finish_reason 到 finishReason 字段', () => {
    const frame = 'data: {"choices":[{"index":0,"delta":{"content":""},"finish_reason":"length"}]}'
    expect(parseFrame(frame)).toEqual({ content: '', reasoning: '', finishReason: 'length' })
  })

  it('content 为空串但携带 finish_reason 的帧不被当 null 丢弃（reasoner 截断末帧）', () => {
    const frame = 'data: {"choices":[{"index":0,"delta":{"content":"","reasoning_content":null},"finish_reason":"length","logprobs":null}]}'
    expect(parseFrame(frame)).toEqual({ content: '', reasoning: '', finishReason: 'length' })
  })

  it('流中间帧 finish_reason 为 null 时不影响内容解析', () => {
    const frame = 'data: {"choices":[{"delta":{"content":"ok"},"finish_reason":null}]}'
    expect(parseFrame(frame)).toEqual({ content: 'ok', reasoning: '', finishReason: null })
  })
})

describe('sendChat 终止态透传', () => {
  const originalFetch = globalThis.fetch
  afterEach(() => {
    // 只还原 fetch；模块顶部的编解码 polyfill 保留给后续用例
    globalThis.fetch = originalFetch
  })

  // 假 fetch 响应：body.getReader 逐块吐 SSE 帧，不依赖 ReadableStream 全局
  const sseResponse = (frames: string[]) => {
    const encoder = new NodeTextEncoder()
    const chunks: Array<{ value: Uint8Array | undefined; done: boolean }> = frames.map(f => ({
      value: encoder.encode(f),
      done: false,
    }))
    chunks.push({ value: undefined, done: true })
    let i = 0
    return {
      ok: true,
      body: {
        getReader: () => ({
          read: async () => chunks[i++],
          releaseLock: () => {},
        }),
      },
    }
  }

  it('末帧 finish_reason=length 时 onDone 收到 length', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([
      'data: {"choices":[{"delta":{"reasoning_content":"思考"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":""},"finish_reason":"length"}]}\n\n',
      'data: [DONE]\n\n',
    ]))
    vi.stubGlobal('fetch', fetchMock)

    const onDone = vi.fn()
    const onDelta = vi.fn()
    const onReasoning = vi.fn()
    await sendChat([{ role: 'user', content: 'hi' }], { onDelta, onReasoning, onDone })

    expect(onReasoning).toHaveBeenCalledWith('思考')
    expect(onDelta).not.toHaveBeenCalled() // 正文为空串不触发 onDelta
    expect(onDone).toHaveBeenCalledWith('length')
  })

  it('正常结束（stop）时 onDone 收到 stop', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sseResponse([
      'data: {"choices":[{"delta":{"content":"完整回答"}}]}\n\n',
      'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n',
      'data: [DONE]\n\n',
    ]))
    vi.stubGlobal('fetch', fetchMock)

    const onDone = vi.fn()
    await sendChat([{ role: 'user', content: 'hi' }], { onDelta: vi.fn(), onDone })

    expect(onDone).toHaveBeenCalledWith('stop')
  })
})

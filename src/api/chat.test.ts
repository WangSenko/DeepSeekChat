import { describe, it, expect } from 'vitest'
import { parseFrame } from './chat'

describe('parseFrame', () => {
  it('解析单个 delta 内容帧', () => {
    const frame = 'data: {"choices":[{"delta":{"content":"Hello"}}]}'
    expect(parseFrame(frame)).toBe('Hello')
  })

  it('累积同一帧内多个 data 行的内容', () => {
    const frame = [
      'data: {"choices":[{"delta":{"content":"foo"}}]}',
      'data: {"choices":[{"delta":{"content":"bar"}}]}',
    ].join('\n')
    expect(parseFrame(frame)).toBe('foobar')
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
    expect(parseFrame(frame)).toBe('ok')
  })
})

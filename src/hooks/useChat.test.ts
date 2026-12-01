import { beforeEach, describe, it, expect, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useChat } from './useChat'
import type { Conversation } from '../types/conversation'
import type { SendChatOptions } from '../api/chat'

// mock 掉网络层与持久化层，聚焦 useChat 自身的状态逻辑
vi.mock('../api/chat', () => ({ sendChat: vi.fn() }))
vi.mock('../db', () => ({ updateConversation: vi.fn() }))

import { sendChat } from '../api/chat'
import { updateConversation } from '../db'

const mockedSend = vi.mocked(sendChat)
const mockedUpdate = vi.mocked(updateConversation)
const syncSpy = vi.fn()

const makeConv = (over: Partial<Conversation> = {}): Conversation => ({
  id: 'c1',
  title: '已有标题',
  messages: [{ id: 'm0', role: 'user', content: 'hi' }],
  createdAt: 1,
  updatedAt: 1,
  ...over,
})

beforeEach(() => {
  vi.clearAllMocks()
  mockedSend.mockResolvedValue(undefined)
})

describe('useChat', () => {
  it('用 conversation 的消息惰性初始化 state', () => {
    const conv = makeConv()
    const { result } = renderHook(() => useChat(conv, syncSpy))
    expect(result.current.messages).toEqual(conv.messages)
    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBeNull()
  })

  it('conversation 为 null 时初始化为空列表', () => {
    const { result } = renderHook(() => useChat(null, syncSpy))
    expect(result.current.messages).toEqual([])
  })

  it('send 追加 user + assistant 消息，并把 onDelta 累加到 assistant', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(async (_msgs, opts: SendChatOptions) => {
      opts.onDelta('Hel')
      opts.onDelta('lo')
      opts.onDone?.()
    })

    const { result } = renderHook(() => useChat(conv, syncSpy))

    act(() => {
      result.current.send('新问题')
    })

    await waitFor(() => expect(result.current.loading).toBe(false))

    // 原有 1 条 + user + assistant
    expect(result.current.messages).toHaveLength(3)
    expect(result.current.messages[1]).toMatchObject({ role: 'user', content: '新问题' })
    expect(result.current.messages[2]).toMatchObject({ role: 'assistant', content: 'Hello' })
    expect(mockedSend).toHaveBeenCalledTimes(1)
  })

  it('发送的历史不含占位的空 assistant 消息', async () => {
    const conv = makeConv()
    const { result } = renderHook(() => useChat(conv, syncSpy))

    act(() => {
      result.current.send('新问题')
    })
    await waitFor(() => expect(mockedSend).toHaveBeenCalled())

    const history = mockedSend.mock.calls[0][0]
    // 历史 = 原有消息 + 新 user，不含空 assistant
    expect(history).toEqual([
      { role: 'user', content: 'hi' },
      { role: 'user', content: '新问题' },
    ])
  })

  it('空白输入或 loading 中不触发 send', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(() => new Promise<void>(() => {})) // 永不 resolve → 保持 loading
    const { result } = renderHook(() => useChat(conv, syncSpy))

    act(() => {
      result.current.send('   ')
    })
    expect(mockedSend).not.toHaveBeenCalled()

    act(() => {
      result.current.send('第一条')
    })
    await waitFor(() => expect(result.current.loading).toBe(true))

    act(() => {
      result.current.send('第二条')
    })
    // loading 期间第二次发送被拦截
    expect(mockedSend).toHaveBeenCalledTimes(1)
  })

  it('首条消息且标题为默认值时自动生成标题并写库', async () => {
    const conv = makeConv({ title: '新对话' })
    const text = '一二三四五六七八九十一二三四五六七八九十一二三四五' // 25 字
    const { result } = renderHook(() => useChat(conv, syncSpy))

    act(() => {
      result.current.send(text)
    })
    await waitFor(() => expect(mockedSend).toHaveBeenCalled())

    // 标题 = 前 20 字 + '...'（超过 20 字时）
    expect(mockedUpdate).toHaveBeenCalledWith(conv.id, {
      title: text.slice(0, 20) + '...',
    })
  })

  it('标题已是非默认值时不重复生成标题', async () => {
    const conv = makeConv({ title: '已有标题' })
    const { result } = renderHook(() => useChat(conv, syncSpy))

    act(() => {
      result.current.send('随便说点什么')
    })
    await waitFor(() => expect(mockedSend).toHaveBeenCalled())

    expect(mockedUpdate).not.toHaveBeenCalledWith(conv.id, { title: expect.any(String) })
  })

  it('onError 回调设置 error 状态', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts?.onError?.('上游炸了')
    })
    const { result } = renderHook(() => useChat(conv, syncSpy))

    act(() => {
      result.current.send('触发错误')
    })
    await waitFor(() => expect(result.current.error).toBe('上游炸了'))
  })

  it('stop 会中止当前请求（signal.aborted 变为 true）', async () => {
    const conv = makeConv()
    let captured: AbortSignal | undefined
    mockedSend.mockImplementation((_m, opts: SendChatOptions) => {
      captured = opts.signal
      return new Promise<void>(() => {}) // 挂起
    })
    const { result } = renderHook(() => useChat(conv, syncSpy))

    act(() => {
      result.current.send('长任务')
    })
    await waitFor(() => expect(captured).toBeDefined())
    expect(captured!.aborted).toBe(false)

    act(() => {
      result.current.stop()
    })
    expect(captured!.aborted).toBe(true)
  })

  it('reset 清空当前会话消息并写库', () => {
    const conv = makeConv()
    const { result } = renderHook(() => useChat(conv, syncSpy))

    act(() => {
      result.current.reset()
    })

    expect(result.current.messages).toEqual([])
    expect(mockedUpdate).toHaveBeenCalledWith(conv.id, { messages: [] })
  })

  it('仅挂载/浏览会话时不写库（避免误刷 updatedAt）', async () => {
    renderHook(() => useChat(makeConv(), syncSpy))
    // 等待超过原 debounce(300ms) 窗口，确认挂载不会触发任何持久化写入
    await new Promise(r => setTimeout(r, 320))
    expect(mockedUpdate).not.toHaveBeenCalled()
    expect(syncSpy).not.toHaveBeenCalled()
  })

  it('send 完成后写回最终消息并回写内存（syncConversation）', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts.onDelta('你好')
      opts.onDone?.()
    })
    // 让 db 返回最新对象，persist 才会回写内存
    mockedUpdate.mockResolvedValue(makeConv({ messages: [] }))

    const { result } = renderHook(() => useChat(conv, syncSpy))

    act(() => {
      result.current.send('在吗')
    })
    await waitFor(() => expect(result.current.loading).toBe(false))
    await waitFor(() => expect(syncSpy).toHaveBeenCalled())

    // 写库时带上了最终 messages（原有 1 条 + user + assistant）
    const msgCall = mockedUpdate.mock.calls.find(c => c[1]?.messages !== undefined)
    expect(msgCall).toBeTruthy()
    expect(msgCall![1].messages).toHaveLength(3)
    expect(msgCall![1].messages![2]).toMatchObject({ role: 'assistant', content: '你好' })
  })
})

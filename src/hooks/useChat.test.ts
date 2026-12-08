import { beforeEach, describe, it, expect, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useChat } from './useChat'
import { DEFAULT_SETTINGS } from './useSettings'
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
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))
    expect(result.current.messages).toEqual(conv.messages)
    expect(result.current.loading).toBe(false)
    expect(result.current.error).toBeNull()
  })

  it('conversation 为 null 时初始化为空列表', () => {
    const { result } = renderHook(() => useChat(null, syncSpy, DEFAULT_SETTINGS))
    expect(result.current.messages).toEqual([])
  })

  it('send 追加 user + assistant 消息，并把 onDelta 累加到 assistant', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(async (_msgs, opts: SendChatOptions) => {
      opts.onDelta('Hel')
      opts.onDelta('lo')
      opts.onDone?.(null)
    })

    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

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
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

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
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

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
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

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
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

    act(() => {
      result.current.send('随便说点什么')
    })
    await waitFor(() => expect(mockedSend).toHaveBeenCalled())

    // 直接检查写库补丁里没出现过 title（expect.any 会引入 any，这里改用类型安全的断言）
    const titlePatches = mockedUpdate.mock.calls.filter(([, patch]) => patch.title !== undefined)
    expect(titlePatches).toHaveLength(0)
  })

  it('onError 回调设置 error 状态', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts?.onError?.('上游炸了')
    })
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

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
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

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

  it('regenerate 截断旧回复并以相同历史重发', async () => {
    const conv = makeConv({
      messages: [
        { id: 'u1', role: 'user', content: 'Q1' },
        { id: 'a1', role: 'assistant', content: 'A1-old' },
      ],
    })
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts.onDelta('A1-new')
      opts.onDone?.(null)
    })
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

    act(() => {
      result.current.regenerate('a1')
    })
    await waitFor(() => expect(result.current.loading).toBe(false))

    // 历史只到 u1，不含被丢弃的旧回复
    expect(mockedSend.mock.calls[0][0]).toEqual([{ role: 'user', content: 'Q1' }])
    // 旧 assistant 被新回复替换，列表长度不变
    expect(result.current.messages).toHaveLength(2)
    expect(result.current.messages[1]).toMatchObject({ role: 'assistant', content: 'A1-new' })
  })

  it('resendFrom 替换 user 内容并截断其后消息重发', async () => {
    const conv = makeConv({
      messages: [
        { id: 'u1', role: 'user', content: 'Q1' },
        { id: 'a1', role: 'assistant', content: 'A1' },
        { id: 'u2', role: 'user', content: 'Q2' },
        { id: 'a2', role: 'assistant', content: 'A2' },
      ],
    })
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts.onDelta('A1-v2')
      opts.onDone?.(null)
    })
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

    act(() => {
      result.current.resendFrom('u1', 'Q1-edited')
    })
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(mockedSend.mock.calls[0][0]).toEqual([{ role: 'user', content: 'Q1-edited' }])
    // u1 之后的消息全部被截断，只剩编辑后的 user + 新 assistant
    expect(result.current.messages).toHaveLength(2)
    expect(result.current.messages[0]).toMatchObject({ id: 'u1', content: 'Q1-edited' })
    expect(result.current.messages[1]).toMatchObject({ role: 'assistant', content: 'A1-v2' })
  })

  it('loading 中禁止 regenerate / resendFrom', async () => {
    const conv = makeConv({
      messages: [
        { id: 'u1', role: 'user', content: 'Q1' },
        { id: 'a1', role: 'assistant', content: 'A1' },
      ],
    })
    mockedSend.mockImplementation(() => new Promise<void>(() => {})) // 挂起保持 loading
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

    act(() => {
      result.current.send('占位请求')
    })
    await waitFor(() => expect(result.current.loading).toBe(true))

    act(() => {
      result.current.regenerate('a1')
    })
    act(() => {
      result.current.resendFrom('u1', '改一下')
    })
    // 只有 send 那一次请求
    expect(mockedSend).toHaveBeenCalledTimes(1)
  })

  it('reset 清空当前会话消息并写库', () => {
    const conv = makeConv()
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

    act(() => {
      result.current.reset()
    })

    expect(result.current.messages).toEqual([])
    expect(mockedUpdate).toHaveBeenCalledWith(conv.id, { messages: [] })
  })

  it('仅挂载/浏览会话时不写库（避免误刷 updatedAt）', async () => {
    renderHook(() => useChat(makeConv(), syncSpy, DEFAULT_SETTINGS))
    // 等待超过原 debounce(300ms) 窗口，确认挂载不会触发任何持久化写入
    await new Promise(r => setTimeout(r, 320))
    expect(mockedUpdate).not.toHaveBeenCalled()
    expect(syncSpy).not.toHaveBeenCalled()
  })

  it('send 完成后写回最终消息并回写内存（syncConversation）', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts.onDelta('你好')
      opts.onDone?.(null)
    })
    // 让 db 返回最新对象，persist 才会回写内存
    mockedUpdate.mockResolvedValue(makeConv({ messages: [] }))

    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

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

  it('send 将 settings 透传给 sendChat（model/temperature/max_tokens）', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts.onDelta('ok')
      opts.onDone?.(null)
    })
    const custom = { ...DEFAULT_SETTINGS, model: 'deepseek-reasoner' as const, temperature: 0.3, maxTokens: 512 }
    const { result } = renderHook(() => useChat(conv, syncSpy, custom))

    act(() => {
      result.current.send('hi')
    })
    await waitFor(() => expect(mockedSend).toHaveBeenCalled())

    const opts = mockedSend.mock.calls[0][1]
    expect(opts.settings).toEqual(custom)
  })

  it('onReasoning 累积到 assistant 消息的 reasoning 字段并持久化', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts.onReasoning?.('think-1')
      opts.onReasoning?.('think-2')
      opts.onDelta('answer')
      opts.onDone?.(null)
    })
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

    act(() => {
      result.current.send('问个难题')
    })
    await waitFor(() => expect(result.current.loading).toBe(false))

    const assistant = result.current.messages[result.current.messages.length - 1]
    expect(assistant).toMatchObject({ role: 'assistant', content: 'answer', reasoning: 'think-1think-2' })

    const msgCall = mockedUpdate.mock.calls.find(c => c[1]?.messages !== undefined)
    expect(msgCall).toBeTruthy()
    const persistedAssistant = msgCall![1].messages![msgCall![1].messages!.length - 1]
    expect(persistedAssistant).toMatchObject({ content: 'answer', reasoning: 'think-1think-2' })
  })

  it('没有 reasoning_content 时不写 reasoning 字段（避免持久化空字符串）', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts.onDelta('just-content')
      opts.onDone?.(null)
    })
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

    act(() => {
      result.current.send('普通问题')
    })
    await waitFor(() => expect(result.current.loading).toBe(false))

    const msgCall = mockedUpdate.mock.calls.find(c => c[1]?.messages !== undefined)
    const persistedAssistant = msgCall![1].messages![msgCall![1].messages!.length - 1]
    expect(persistedAssistant.reasoning).toBeUndefined()
  })

  it('onDone 报 length 时给 assistant 消息打 truncated 标记并持久化', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts.onReasoning?.('思考片段')
      opts.onDone?.('length')
    })
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

    act(() => {
      result.current.send('会触发截断的问题')
    })
    await waitFor(() => expect(result.current.loading).toBe(false))

    // 内存态：空气泡 + 截断标记（UI 据此渲染截断提示而非永久加载点）
    expect(result.current.messages[2]).toMatchObject({ role: 'assistant', content: '', truncated: true })

    // 持久化：写库的最终 messages 也带截断标记，刷新后仍可见
    const msgCall = mockedUpdate.mock.calls.find(c => c[1]?.messages !== undefined)
    expect(msgCall![1].messages![2]).toMatchObject({ truncated: true })
  })

  it('onDone 报 stop 或未报终止态时不打 truncated 标记', async () => {
    const conv = makeConv()
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts.onDelta('完整回答')
      opts.onDone?.('stop')
    })
    const { result } = renderHook(() => useChat(conv, syncSpy, DEFAULT_SETTINGS))

    act(() => {
      result.current.send('正常问题')
    })
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.messages[2].truncated).toBeUndefined()
  })

  it('regenerate 支持 settingsOverride：截断后以不限额度重发', async () => {
    const conv = makeConv({
      messages: [
        { id: 'u1', role: 'user', content: 'Q1' },
        { id: 'a1', role: 'assistant', content: '残', truncated: true },
      ],
    })
    mockedSend.mockImplementation(async (_m, opts: SendChatOptions) => {
      opts.onDelta('A1-full')
      opts.onDone?.('stop')
    })
    const limited = { ...DEFAULT_SETTINGS, maxTokens: 256 }
    const { result } = renderHook(() => useChat(conv, syncSpy, limited))

    act(() => {
      result.current.regenerate('a1', { maxTokens: null })
    })
    await waitFor(() => expect(mockedSend).toHaveBeenCalled())

    // 本次请求用 override 后的设置（maxTokens 被清空），其余字段仍取全局设置
    expect(mockedSend.mock.calls[0][1].settings).toEqual({ ...limited, maxTokens: null })
  })
})

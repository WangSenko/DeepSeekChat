import 'fake-indexeddb/auto'
import { beforeEach, describe, it, expect } from 'vitest'
import {
  getAllConversations,
  getConversation,
  createConversation,
  updateConversation,
  deleteConversation,
} from './index'

// 每个用例前清空 store，保证测试相互独立
beforeEach(async () => {
  const all = await getAllConversations()
  await Promise.all(all.map(c => deleteConversation(c.id)))
})

describe('db / IndexedDB CRUD', () => {
  it('createConversation 生成带默认值的会话', async () => {
    const conv = await createConversation()
    expect(conv.id).toBeTruthy()
    expect(conv.title).toBe('新会话')
    expect(conv.messages).toEqual([])
    expect(typeof conv.createdAt).toBe('number')
    expect(typeof conv.updatedAt).toBe('number')
  })

  it('createConversation 支持自定义标题', async () => {
    const conv = await createConversation('自定义标题')
    expect(conv.title).toBe('自定义标题')
  })

  it('getConversation 按 id 读取，缺失返回 undefined', async () => {
    const conv = await createConversation()
    const found = await getConversation(conv.id)
    expect(found?.id).toBe(conv.id)

    const missing = await getConversation('not-exist')
    expect(missing).toBeUndefined()
  })

  it('getAllConversations 按 updatedAt 倒序返回', async () => {
    const a = await createConversation('A')
    const b = await createConversation('B')

    // 等待 2ms 确保时间戳不同（Date.now() 精度为 1ms）
    await new Promise(r => setTimeout(r, 2))

    // 更新 a，使其 updatedAt 变为最新，应排到最前
    await updateConversation(a.id, { title: 'A2' })

    const all = await getAllConversations()
    expect(all.map(c => c.id)).toEqual([a.id, b.id])
    expect(all[0].title).toBe('A2')
  })

  it('updateConversation 合并字段并刷新 updatedAt', async () => {
    const conv = await createConversation()
    const before = conv.updatedAt

    const messages = [{ id: 'm1', role: 'user' as const, content: 'hi' }]
    const updated = await updateConversation(conv.id, { messages })

    expect(updated?.messages).toEqual(messages)
    expect(updated?.title).toBe('新会话') // 未传的字段保持原值
    expect(updated?.updatedAt).toBeGreaterThanOrEqual(before)

    // 已落库
    const reloaded = await getConversation(conv.id)
    expect(reloaded?.messages).toEqual(messages)
  })

  it('updateConversation 对不存在的 id 返回 undefined', async () => {
    const res = await updateConversation('not-exist', { title: 'x' })
    expect(res).toBeUndefined()
  })

  it('deleteConversation 删除会话', async () => {
    const conv = await createConversation()
    await deleteConversation(conv.id)
    expect(await getConversation(conv.id)).toBeUndefined()
  })
})

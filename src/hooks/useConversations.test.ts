import 'fake-indexeddb/auto'
import { beforeEach, describe, it, expect } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import useConversations from './useConversations'
import { getAllConversations, deleteConversation } from '../db'

// 每个用例前清空 IndexedDB，保证从"无会话"的干净状态开始
beforeEach(async () => {
  const all = await getAllConversations()
  await Promise.all(all.map(c => deleteConversation(c.id)))
})

const renderLoaded = async () => {
  const { result } = renderHook(() => useConversations())
  await waitFor(() => expect(result.current.loading).toBe(false))
  return result
}

describe('useConversations', () => {
  it('首次加载（库为空）时保持空列表，不自动创建', async () => {
    const result = await renderLoaded()
    expect(result.current.conversations).toHaveLength(0)
    expect(result.current.currentId).toBeNull()
    expect(result.current.currentConversation).toBeNull()
  })

  it('createNew 在列表头部插入新会话并选中它', async () => {
    const result = await renderLoaded()
    await act(async () => {
      await result.current.createNew()
    })
    const firstId = result.current.conversations[0].id
    expect(result.current.currentId).toBe(firstId)

    await act(async () => {
      await result.current.createNew()
    })

    expect(result.current.conversations).toHaveLength(2)
    expect(result.current.conversations[1].id).toBe(firstId) // 旧的被挤到后面
    expect(result.current.currentId).toBe(result.current.conversations[0].id) // 选中新的
  })

  it('selectConversation 切换当前会话', async () => {
    const result = await renderLoaded()
    await act(async () => {
      await result.current.createNew()
    })
    await act(async () => {
      await result.current.createNew()
    })
    const otherId = result.current.conversations[1].id

    act(() => {
      result.current.selectConversation(otherId)
    })

    expect(result.current.currentId).toBe(otherId)
    expect(result.current.currentConversation?.id).toBe(otherId)
  })

  it('removeConversation 删除当前会话后自动选中下一个', async () => {
    const result = await renderLoaded()
    await act(async () => {
      await result.current.createNew()
    })
    await act(async () => {
      await result.current.createNew()
    })
    const currentId = result.current.currentId!
    const nextId = result.current.conversations.find(c => c.id !== currentId)!.id

    await act(async () => {
      await result.current.removeConversation(currentId)
    })

    expect(result.current.conversations).toHaveLength(1)
    expect(result.current.currentId).toBe(nextId)
  })

  it('removeConversation 删除最后一个会话后列表为空、currentId 置空', async () => {
    const result = await renderLoaded()
    await act(async () => {
      await result.current.createNew()
    })
    const onlyId = result.current.conversations[0].id

    await act(async () => {
      await result.current.removeConversation(onlyId)
    })

    expect(result.current.conversations).toHaveLength(0)
    expect(result.current.currentId).toBeNull()
    expect(result.current.currentConversation).toBeNull()
  })

  it('renameConversation 更新会话标题', async () => {
    const result = await renderLoaded()
    await act(async () => {
      await result.current.createNew()
    })
    const id = result.current.conversations[0].id

    await act(async () => {
      await result.current.renameConversation(id, '改名了')
    })

    expect(result.current.conversations[0].title).toBe('改名了')
    // 已落库
    const all = await getAllConversations()
    expect(all.find(c => c.id === id)?.title).toBe('改名了')
  })

  it('syncConversation 用最新对象整体替换内存中的会话（双写一致）', async () => {
    const result = await renderLoaded()
    await act(async () => {
      await result.current.createNew()
    })
    const target = result.current.conversations[0]
    const updated = {
      ...target,
      title: '同步标题',
      messages: [{ id: 'm1', role: 'user' as const, content: 'hi' }],
    }

    act(() => {
      result.current.syncConversation(updated)
    })

    const synced = result.current.conversations.find(c => c.id === target.id)!
    expect(synced.title).toBe('同步标题')
    expect(synced.messages).toHaveLength(1)
  })
})

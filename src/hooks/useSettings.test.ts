import { beforeEach, describe, it, expect } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useSettings, DEFAULT_SETTINGS } from './useSettings'

// 每个用例前清空 localStorage，保证从干净状态开始
beforeEach(() => {
    localStorage.clear()
})

describe('useSettings · settings', () => {
    it('localStorage 为空时返回默认设置', () => {
        const { result } = renderHook(() => useSettings())
        expect(result.current.settings).toEqual(DEFAULT_SETTINGS)
    })

    it('updateSettings 合并 patch 并持久化到 localStorage', () => {
        const { result } = renderHook(() => useSettings())
        act(() => {
            result.current.updateSettings({ model: 'deepseek-reasoner', temperature: 0.5 })
        })
        expect(result.current.settings.model).toBe('deepseek-reasoner')
        expect(result.current.settings.temperature).toBe(0.5)
        // 未 patch 的字段保持默认
        expect(result.current.settings.maxTokens).toBeNull()

        const raw = localStorage.getItem('deepseek-chat-settings')
        expect(raw).not.toBeNull()
        expect(JSON.parse(raw!)).toMatchObject({ model: 'deepseek-reasoner', temperature: 0.5 })
    })

    it('挂载时从 localStorage 读取已有设置（部分字段回退默认）', () => {
        localStorage.setItem(
            'deepseek-chat-settings',
            JSON.stringify({ model: 'deepseek-reasoner', temperature: 1.5 })
        )
        const { result } = renderHook(() => useSettings())
        expect(result.current.settings).toEqual({
            model: 'deepseek-reasoner',
            temperature: 1.5,
            maxTokens: null,
        })
    })

    it('localStorage 内容损坏时回退默认设置', () => {
        localStorage.setItem('deepseek-chat-settings', '{ not valid json')
        const { result } = renderHook(() => useSettings())
        expect(result.current.settings).toEqual(DEFAULT_SETTINGS)
    })

    it('localStorage 内容为非对象时回退默认设置', () => {
        localStorage.setItem('deepseek-chat-settings', 'null')
        const { result } = renderHook(() => useSettings())
        expect(result.current.settings).toEqual(DEFAULT_SETTINGS)
    })
})

describe('useSettings · drafts', () => {
    it('getDraft 在无数据时返回空串', () => {
        const { result } = renderHook(() => useSettings())
        expect(result.current.getDraft('conv-1')).toBe('')
    })

    it('setDraft 后 getDraft 读到相同文本，且写入 localStorage', () => {
        const { result } = renderHook(() => useSettings())
        act(() => {
            result.current.setDraft('conv-1', '未发送的文字')
        })
        expect(result.current.getDraft('conv-1')).toBe('未发送的文字')

        const raw = localStorage.getItem('deepseek-chat-drafts')
        expect(raw).not.toBeNull()
        expect(JSON.parse(raw!)).toEqual({ 'conv-1': '未发送的文字' })
    })

    it('不同会话的草稿互不干扰', () => {
        const { result } = renderHook(() => useSettings())
        act(() => {
            result.current.setDraft('a', 'draft-a')
            result.current.setDraft('b', 'draft-b')
        })
        expect(result.current.getDraft('a')).toBe('draft-a')
        expect(result.current.getDraft('b')).toBe('draft-b')
        expect(result.current.getDraft('c')).toBe('')
    })

    it('setDraft 空串等价于清除该会话草稿', () => {
        const { result } = renderHook(() => useSettings())
        act(() => {
            result.current.setDraft('conv-1', 'hello')
        })
        expect(result.current.getDraft('conv-1')).toBe('hello')

        act(() => {
            result.current.setDraft('conv-1', '')
        })
        expect(result.current.getDraft('conv-1')).toBe('')
        expect(JSON.parse(localStorage.getItem('deepseek-chat-drafts')!)).toEqual({})
    })

    it('clearDraft 只清除目标会话，保留其他会话草稿', () => {
        const { result } = renderHook(() => useSettings())
        act(() => {
            result.current.setDraft('a', 'draft-a')
            result.current.setDraft('b', 'draft-b')
            result.current.clearDraft('a')
        })
        expect(result.current.getDraft('a')).toBe('')
        expect(result.current.getDraft('b')).toBe('draft-b')
    })

    it('clearDraft 对不存在的会话是 no-op', () => {
        const { result } = renderHook(() => useSettings())
        act(() => {
            result.current.clearDraft('nonexistent')
        })
        // 不应创建 drafts 存储条目
        expect(localStorage.getItem('deepseek-chat-drafts')).toBeNull()
    })

    it('drafts 存储损坏时 getDraft 回退空串、setDraft 可正常写入', () => {
        localStorage.setItem('deepseek-chat-drafts', '{ broken')
        const { result } = renderHook(() => useSettings())
        expect(result.current.getDraft('x')).toBe('')
        act(() => {
            result.current.setDraft('x', 'recovered')
        })
        expect(result.current.getDraft('x')).toBe('recovered')
    })

    it('drafts 中的非字符串脏值被过滤', () => {
        localStorage.setItem(
            'deepseek-chat-drafts',
            JSON.stringify({ ok: 'text', bad: 123, worse: null })
        )
        const { result } = renderHook(() => useSettings())
        expect(result.current.getDraft('ok')).toBe('text')
        expect(result.current.getDraft('bad')).toBe('')
        expect(result.current.getDraft('worse')).toBe('')
    })
})

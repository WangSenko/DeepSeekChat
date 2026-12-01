import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Sidebar from './Sidebar'
import type { Conversation } from '../types/conversation'

const now = Date.now()
const convs: Conversation[] = [
  { id: 'a', title: '会话A', messages: [], createdAt: now, updatedAt: now },
  { id: 'b', title: '会话B', messages: [], createdAt: now, updatedAt: now },
]

const renderSidebar = (over: Partial<Parameters<typeof Sidebar>[0]> = {}) => {
  const props = {
    conversations: convs,
    currentId: 'a',
    onSelect: vi.fn(),
    onCreate: vi.fn(),
    onDelete: vi.fn(),
    onRename: vi.fn(),
    ...over,
  }
  const result = render(<Sidebar {...props} />)
  return { props, ...result }
}

describe('Sidebar', () => {
  it('渲染新建按钮与全部会话', () => {
    renderSidebar()
    expect(screen.getByText('+ 新对话')).toBeInTheDocument()
    expect(screen.getByText('会话A')).toBeInTheDocument()
    expect(screen.getByText('会话B')).toBeInTheDocument()
  })

  it('点击新建按钮触发 onCreate', async () => {
    const { props } = renderSidebar()
    await userEvent.click(screen.getByText('+ 新对话'))
    expect(props.onCreate).toHaveBeenCalledTimes(1)
  })

  it('当前会话被标记为 active', () => {
    const { container } = renderSidebar({ currentId: 'b' })
    const items = container.querySelectorAll('.sidebar-item')
    expect(items[0].classList.contains('active')).toBe(false)
    expect(items[1].classList.contains('active')).toBe(true)
  })

  it('空列表时只渲染新建按钮', () => {
    const { container } = renderSidebar({ conversations: [] })
    expect(container.querySelectorAll('.sidebar-item')).toHaveLength(0)
    expect(screen.getByText('+ 新对话')).toBeInTheDocument()
  })
})

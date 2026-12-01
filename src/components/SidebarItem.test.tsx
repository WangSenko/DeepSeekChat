import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SidebarItem from './SidebarItem'
import type { Conversation } from '../types/conversation'

const makeConv = (over: Partial<Conversation> = {}): Conversation => ({
  id: 'c1',
  title: '测试会话',
  messages: [],
  createdAt: Date.now(),
  updatedAt: Date.now(),
  ...over,
})

const render_ = (over: Partial<Conversation> = {}, handlers = {}) => {
  const props = {
    onSelect: vi.fn(),
    onDelete: vi.fn(),
    onRename: vi.fn(),
    ...handlers,
  }
  render(
    <SidebarItem
      conversation={makeConv(over)}
      active={false}
      onSelect={props.onSelect}
      onDelete={props.onDelete}
      onRename={props.onRename}
    />,
  )
  return props
}

describe('SidebarItem', () => {
  it('渲染标题与相对时间', () => {
    render_()
    expect(screen.getByText('测试会话')).toBeInTheDocument()
    expect(screen.getByText('刚刚')).toBeInTheDocument()
  })

  it('标题为空时回退显示“新对话”', () => {
    render_({ title: '' })
    expect(screen.getByText('新对话')).toBeInTheDocument()
  })

  it('点击条目触发 onSelect(id)', async () => {
    const { onSelect } = render_()
    await userEvent.click(screen.getByText('测试会话'))
    expect(onSelect).toHaveBeenCalledWith('c1')
  })

  it('点击删除按钮触发 onDelete 且不冒泡触发 onSelect', async () => {
    const { onSelect, onDelete } = render_()
    await userEvent.click(screen.getByText('×'))
    expect(onDelete).toHaveBeenCalledWith('c1')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('双击标题进入编辑，输入后 Enter 触发 onRename', async () => {
    const { onRename } = render_()
    await userEvent.dblClick(screen.getByText('测试会话'))

    const input = screen.getByDisplayValue('测试会话')
    await userEvent.clear(input)
    await userEvent.type(input, '新名字{Enter}')

    expect(onRename).toHaveBeenCalledWith('c1', '新名字')
  })

  it('Esc 取消编辑，不触发 onRename', async () => {
    const { onRename } = render_()
    await userEvent.dblClick(screen.getByText('测试会话'))

    const input = screen.getByDisplayValue('测试会话')
    await userEvent.type(input, 'xx{Escape}')

    expect(onRename).not.toHaveBeenCalled()
  })
})

import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// 每个用例结束后卸载 React 树，避免组件与副作用在测试间相互污染
afterEach(() => {
  cleanup()
})

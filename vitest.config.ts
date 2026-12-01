import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// 独立的测试配置：使用纯 react() 插件（不引入 react-compiler），
// 与 vite.config.ts 的生产构建管线隔离，避免编译器对测试环境造成干扰。
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/test/**',
        'src/**/*.test.{ts,tsx}',
        'src/main.tsx',
      ],
    },
  },
})

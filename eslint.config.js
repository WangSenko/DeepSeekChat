import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'server/dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommendedTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        // 类型感知 lint：让 ESLint 也能抓到 TS2554 之类的类型错误
        // 测试文件已由 tsconfig.app.json 纳入项目，projectService 会自动按各自 tsconfig 解析
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // 测试专用：mock 实现常声明为 async 以满足 Promise 返回类型，但体内不一定真的 await，
    // require-await 在此只会逼出 `return Promise.resolve()` 这类噪音，故仅在测试文件关掉
    files: ['src/**/*.test.{ts,tsx}', 'src/test/setup.ts'],
    rules: {
      '@typescript-eslint/require-await': 'off',
    },
  },
])

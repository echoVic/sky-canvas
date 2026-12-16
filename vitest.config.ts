/// <reference types="vitest" />

import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/tests/setup.ts'],
    include: [
      'src/**/__tests__/**/*.{test,spec}.{js,ts,jsx,tsx}',
      'src/**/*.{test,spec}.{js,ts,jsx,tsx}',
      'packages/**/__tests__/**/*.{test,spec}.{js,ts,jsx,tsx}',
      'packages/**/*.{test,spec}.{js,ts,jsx,tsx}',
    ],
    exclude: [
      'node_modules',
      'dist',
      'src/tests/e2e',
      'src/tests/integration',
      'examples',
      // inkgpu 用自己的 vitest 配置（node 环境、真实的 @napi-rs/canvas）
      'packages/inkgpu/**',
    ],
    coverage: {
      reporter: ['text', 'json', 'html'],
      exclude: [
        'node_modules/',
        'packages/',
        'dist/',
        'examples/',
        'src/tests/',
        '**/*.d.ts',
        '**/index.ts',
        'src/main.tsx',
        'vite.config.ts',
        'tailwind.config.js',
        'postcss.config.js',
      ],
      thresholds: {
        global: {
          branches: 85,
          functions: 85,
          lines: 85,
          statements: 85,
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@sky-canvas/renderer': resolve(__dirname, 'packages/render-engine/src'),
      '@sky-canvas/sdk': resolve(__dirname, 'packages/canvas-sdk/src'),
      // 可选原生依赖(未安装):别名到测试桩,使 Vite 静态分析可解析;
      // 真实行为由各测试的 vi.mock 覆盖(含"未安装"报错分支)。
      '@napi-rs/canvas': resolve(
        __dirname,
        'packages/render-engine/src/raster/__tests__/__stubs__/napi-canvas-stub.ts'
      ),
    },
  },
})

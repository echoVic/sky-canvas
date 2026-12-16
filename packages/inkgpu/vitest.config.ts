import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/__tests__/**/*.test.ts', 'test/**/*.test.ts'],
    // Dawn 是原生模块，放在子进程里跑，避免 worker_threads 带来的问题
    pool: 'forks',
    testTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // browser-device 只能在浏览器里覆盖，由 test:browser 验证
      exclude: ['src/**/__tests__/**', 'src/gpu/browser-device.ts', 'src/index.ts', 'src/node.ts'],
      thresholds: { branches: 85, functions: 85, lines: 85, statements: 85 },
    },
  },
})

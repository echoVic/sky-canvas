import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { type Browser, chromium, type Page } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { renderFrame } from '../../src/gpu/frame-renderer.js'
import { diffRatio, MAX_DIFF_RATIO } from '../golden/golden.js'
import { SCENES } from '../golden/scenes.js'
import { gpuDevice } from '../gpu.js'

// 与旧包 WebGPUHeadlessRenderer 的 macOS 启动参数一致
const ARGS = [
  '--enable-unsafe-webgpu',
  '--ignore-gpu-blocklist',
  '--enable-webgpu-developer-features',
]
const enabled = process.env.INKGPU_BROWSER_TEST === '1'

describe.runIf(enabled && gpuDevice)('浏览器 L0 与 Dawn 一致', () => {
  const device = gpuDevice as GPUDevice
  let server: Server
  let browser: Browser
  let page: Page

  beforeAll(async () => {
    const bundle = await build({
      entryPoints: [fileURLToPath(new URL('./entry.ts', import.meta.url))],
      bundle: true,
      format: 'esm',
      platform: 'browser',
      write: false,
    })
    const js = bundle.outputFiles[0]?.text ?? ''
    server = createServer((req, res) => {
      if (req.url === '/entry.js') {
        res.writeHead(200, { 'content-type': 'text/javascript' }).end(js)
      } else {
        res
          .writeHead(200, { 'content-type': 'text/html' })
          .end('<script type="module" src="/entry.js"></script>')
      }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    browser = await chromium.launch({ args: ARGS })
    page = await browser.newPage()
    page.on('pageerror', (error) => console.error('[browser]', error.message))
    await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`)
    await page.waitForFunction(() => typeof window.inkgpuRender === 'function')
  })

  afterAll(async () => {
    await browser?.close()
    server?.close()
  })

  it.each(Object.keys(SCENES))('%s', async (name) => {
    const scene = SCENES[name]?.()
    if (!scene) throw new Error(`未知场景 ${name}`)
    const dawn = await renderFrame(device, scene.list, { scale: scene.scale })
    const result = await page.evaluate((n) => window.inkgpuRender?.(n), name)
    if (!result) throw new Error('浏览器端没有返回结果')
    const chrome = {
      width: result.width,
      height: result.height,
      pixels: new Uint8Array(Buffer.from(result.base64, 'base64')),
    }
    expect(diffRatio(chrome, dawn)).toBeLessThanOrEqual(MAX_DIFF_RATIO)
  })
})

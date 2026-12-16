// 浏览器端测试入口：由 consistency.test.ts 用 esbuild 打包后在 Chromium 里运行

import { createBrowserGpu } from '../../src/gpu/browser-device.js'
import { renderFrame } from '../../src/gpu/frame-renderer.js'
import { SCENES } from '../golden/scenes.js'

declare global {
  interface Window {
    inkgpuRender?: (name: string) => Promise<{ width: number; height: number; base64: string }>
  }
}

const devicePromise = createBrowserGpu()

window.inkgpuRender = async (name) => {
  const scene = SCENES[name]?.()
  if (!scene) throw new Error(`未知场景 ${name}`)
  const frame = await renderFrame(await devicePromise, scene.list, { scale: scene.scale })
  let binary = ''
  for (let i = 0; i < frame.pixels.length; i += 0x8000) {
    binary += String.fromCharCode(...frame.pixels.subarray(i, i + 0x8000))
  }
  return { width: frame.width, height: frame.height, base64: btoa(binary) }
}

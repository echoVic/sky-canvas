import { InkgpuError } from '../errors.js'

const HINT =
  '使用支持 WebGPU 的浏览器（Chrome 113+）；headless Chromium 需加 --enable-unsafe-webgpu'

/** 浏览器端获取 device（studio 用，M4）。与 Node 端共用 renderFrame 和同一套 WGSL。 */
export async function createBrowserGpu(): Promise<GPUDevice> {
  if (typeof navigator === 'undefined' || !navigator.gpu) {
    throw new InkgpuError('E301', '当前环境没有 navigator.gpu', HINT)
  }
  const adapter = await navigator.gpu.requestAdapter()
  if (!adapter) throw new InkgpuError('E301', '浏览器没有可用的 WebGPU adapter', HINT)
  return adapter.requestDevice()
}

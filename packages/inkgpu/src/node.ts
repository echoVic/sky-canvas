// inkgpu/node：Node 专用入口（Dawn device + PNG 输出）
import type { DisplayList } from './display/types.js'
import { type RenderOptions, renderFrame } from './gpu/frame-renderer.js'
import { getNodeGpu } from './gpu/node-device.js'
import { encodePNG } from './output/png.js'

export { createNodeGpu, getNodeGpu, type NodeGpu } from './gpu/node-device.js'
export { decodePNG, encodePNG } from './output/png.js'

export interface PNGResult {
  png: Buffer
  /** 物理像素尺寸 */
  width: number
  height: number
}

/** 用进程内共享的 Dawn device 渲染显示列表并编码为 PNG。 */
export async function renderToPNG(
  list: DisplayList,
  options: RenderOptions = {}
): Promise<PNGResult> {
  const { device } = await getNodeGpu()
  const frame = await renderFrame(device, list, options)
  return { png: await encodePNG(frame), width: frame.width, height: frame.height }
}

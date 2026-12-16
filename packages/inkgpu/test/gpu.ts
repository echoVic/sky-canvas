import { getNodeGpu } from '../src/gpu/node-device.js'

/** GPU 测试共用的 device。没有 adapter 时为 null（测试标为 skipped）；INKGPU_REQUIRE_GPU=1 时直接失败。 */
async function probe(): Promise<GPUDevice | null> {
  try {
    return (await getNodeGpu()).device
  } catch (error) {
    if (process.env.INKGPU_REQUIRE_GPU === '1') throw error
    console.warn(`[inkgpu] 没有可用的 GPU，跳过 GPU 测试：${String(error)}`)
    return null
  }
}

export const gpuDevice = await probe()

/** 读取 RGBA 像素 (x, y)，坐标是物理像素。 */
export function pixelAt(
  frame: { width: number; pixels: Uint8Array },
  x: number,
  y: number
): [number, number, number, number] {
  const i = (y * frame.width + x) * 4
  const p = frame.pixels
  return [p[i] ?? -1, p[i + 1] ?? -1, p[i + 2] ?? -1, p[i + 3] ?? -1]
}

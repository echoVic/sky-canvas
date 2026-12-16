import { describe, expect, it } from 'vitest'
import { gpuDevice } from '../../../test/gpu.js'
import { createWriter, finishBatch, pushCircle } from '../../display/builders.js'
import type { RGBA } from '../../display/types.js'
import { type RenderedFrame, renderFrame } from '../frame-renderer.js'

const WHITE: RGBA = [1, 1, 1, 1]
const BLACK: RGBA = [0, 0, 0, 1]
/** 圆心相对物理像素网格的偏移：像素角、像素中心、任意位置 */
const OFFSETS: Array<[number, number]> = [
  [0, 0],
  [0.5, 0.5],
  [0.3, 0.7],
]
const CASES = [1.5, 3, 10].flatMap((r) => [1, 2].map((scale) => [r, scale] as const))

/** 物理像素窗口 [x0, x1) × [0, height) 内的墨量 Σ(1 − 亮度)，亮度按 Rec.709 */
function inkIn(frame: RenderedFrame, x0: number, x1: number): number {
  let sum = 0
  for (let y = 0; y < frame.height; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * frame.width + x) * 4
      const p = frame.pixels
      const luminance = 0.2126 * (p[i] ?? 0) + 0.7152 * (p[i + 1] ?? 0) + 0.0722 * (p[i + 2] ?? 0)
      sum += 1 - luminance / 255
    }
  }
  return sum
}

describe.runIf(gpuDevice)('circle 墨量与理想圆面积一致（与 SVG/Canvas 视觉对等）', () => {
  const device = gpuDevice as GPUDevice

  it.each(CASES)('r=%s scale=%s：墨量在 π(r·scale)² 的 ±10% 内', async (r, scale) => {
    // 每个点占一个 cell×cell 的逻辑格子，四周留足抗锯齿余量
    const cell = 2 * Math.ceil(r) + 4
    const w = createWriter('circle')
    OFFSETS.forEach(([ox, oy], i) => {
      pushCircle(w, cell * i + cell / 2 + ox / scale, cell / 2 + oy / scale, r, BLACK)
    })
    const list = { width: cell * OFFSETS.length, height: cell, background: WHITE, batches: [] }
    const frame = await renderFrame(device, { ...list, batches: [finishBatch(w)] }, { scale })
    const ideal = Math.PI * (r * scale) ** 2
    const span = cell * scale
    OFFSETS.forEach((offset, i) => {
      const ratio = inkIn(frame, i * span, (i + 1) * span) / ideal
      expect.soft(ratio, `偏移 ${offset.join(',')}`).toBeGreaterThanOrEqual(0.9)
      expect.soft(ratio, `偏移 ${offset.join(',')}`).toBeLessThanOrEqual(1.1)
    })
  })
})

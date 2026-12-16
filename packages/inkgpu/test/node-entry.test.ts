import { describe, expect, it } from 'vitest'
import { createWriter, finishBatch, pushRect } from '../src/display/builders.js'
import { decodePNG, renderToPNG } from '../src/node.js'
import { gpuDevice, pixelAt } from './gpu.js'

describe.runIf(gpuDevice)('renderToPNG', () => {
  it('输出物理尺寸的 PNG，内容与显示列表一致', async () => {
    const w = createWriter('rect')
    pushRect(w, 0, 0, 5, 10, [1, 0, 0, 1])
    const result = await renderToPNG(
      { width: 10, height: 10, background: [1, 1, 1, 1], batches: [finishBatch(w)] },
      { scale: 2 }
    )
    expect([result.width, result.height]).toEqual([20, 20])
    const decoded = await decodePNG(result.png)
    expect(pixelAt(decoded, 4, 10)).toEqual([255, 0, 0, 255])
    expect(pixelAt(decoded, 15, 10)).toEqual([255, 255, 255, 255])
  })
})

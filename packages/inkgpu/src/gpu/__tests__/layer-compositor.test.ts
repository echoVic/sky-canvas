import { describe, expect, it } from 'vitest'
import { gpuDevice, pixelAt } from '../../../test/gpu.js'
import { createWriter, finishBatch, pushRect, pushSegment } from '../../display/builders.js'
import type { Batch, DisplayList, RGBA } from '../../display/types.js'
import { renderFrame } from '../frame-renderer.js'

const WHITE: RGBA = [1, 1, 1, 1]

/** 一条在 (20,10) 拐弯的折线：两段在 x∈[18,20]、y∈[10,12] 重叠，像素 (19,11) 在重叠区内。 */
function polyline(color: RGBA, layerOpacity?: number): Batch {
  const w = createWriter('segment')
  pushSegment(w, 2, 10, 20, 10, 4, color)
  pushSegment(w, 20, 10, 20, 28, 4, color)
  return finishBatch(w, layerOpacity === undefined ? {} : { layerOpacity })
}

function scene(batches: Batch[]): DisplayList {
  return { width: 32, height: 32, background: WHITE, batches }
}

describe.runIf(gpuDevice)('layerOpacity 图层合成', () => {
  const device = gpuDevice as GPUDevice

  it('整条折线先不透明再整体半透明：拐点不会因重叠而变深', async () => {
    const frame = await renderFrame(device, scene([polyline([1, 0, 0, 1], 0.5)]))
    const middle = pixelAt(frame, 10, 10)
    const joint = pixelAt(frame, 19, 11)
    expect(Math.abs(middle[1] - 128)).toBeLessThanOrEqual(1)
    expect(joint).toEqual(middle)
  })

  it('对照：逐实例半透明时拐点被画两次，颜色更深', async () => {
    const frame = await renderFrame(device, scene([polyline([1, 0, 0, 0.5])]))
    expect(pixelAt(frame, 19, 11)[1]).toBeLessThan(pixelAt(frame, 10, 10)[1] - 30)
  })

  it('图层前后的普通批次保持绘制顺序', async () => {
    const under = createWriter('rect')
    pushRect(under, 0, 0, 32, 32, [0, 0, 1, 1])
    const over = createWriter('rect')
    pushRect(over, 0, 0, 4, 4, [0, 1, 0, 1])
    const frame = await renderFrame(
      device,
      scene([finishBatch(under), polyline([1, 0, 0, 1], 0.5), finishBatch(over)])
    )
    const [r, g, b] = pixelAt(frame, 10, 10)
    expect([Math.abs(r - 128) <= 1, g, Math.abs(b - 128) <= 1]).toEqual([true, 0, true])
    expect(pixelAt(frame, 1, 1)).toEqual([0, 255, 0, 255])
  })

  it('layerOpacity=1 等同于直接绘制', async () => {
    const direct = await renderFrame(device, scene([polyline([1, 0, 0, 1])]))
    const layered = await renderFrame(device, scene([polyline([1, 0, 0, 1], 1)]))
    expect(Buffer.from(layered.pixels).equals(Buffer.from(direct.pixels))).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import { gpuDevice } from '../../../test/gpu.js'
import { alignedBytesPerRow, readTexturePixels } from '../readback.js'

describe('alignedBytesPerRow', () => {
  it('按 256 字节对齐', () => {
    expect(alignedBytesPerRow(1)).toBe(256)
    expect(alignedBytesPerRow(64)).toBe(256)
    expect(alignedBytesPerRow(65)).toBe(512)
  })
})

describe.runIf(gpuDevice)('Node device（Dawn）', () => {
  const device = gpuDevice as GPUDevice

  it('清屏后读回的像素等于清屏色', async () => {
    const texture = device.createTexture({
      size: [65, 3],
      format: 'rgba8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    })
    const encoder = device.createCommandEncoder()
    encoder
      .beginRenderPass({
        colorAttachments: [
          {
            view: texture.createView(),
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: { r: 1, g: 0, b: 0, a: 1 },
          },
        ],
      })
      .end()
    device.queue.submit([encoder.finish()])
    const pixels = await readTexturePixels(device, texture)
    texture.destroy()
    expect(pixels.length).toBe(65 * 3 * 4)
    expect(Array.from(pixels.subarray(0, 4))).toEqual([255, 0, 0, 255])
    expect(Array.from(pixels.subarray(pixels.length - 4))).toEqual([255, 0, 0, 255])
  })
})

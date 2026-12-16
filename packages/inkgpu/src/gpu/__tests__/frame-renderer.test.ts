import { describe, expect, it } from 'vitest'
import { gpuDevice, pixelAt } from '../../../test/gpu.js'
import {
  createWriter,
  finishBatch,
  pushCircle,
  pushRect,
  pushSegment,
  pushTrapezoid,
} from '../../display/builders.js'
import type { Batch, DisplayList, RGBA } from '../../display/types.js'
import { InkgpuError } from '../../errors.js'
import { renderFrame } from '../frame-renderer.js'

const WHITE: RGBA = [1, 1, 1, 1]
const RED: RGBA = [1, 0, 0, 1]
const BLUE: RGBA = [0, 0, 1, 1]

function list(width: number, height: number, batches: Batch[]): DisplayList {
  return { width, height, background: WHITE, batches }
}

function rects(items: Array<[number, number, number, number, RGBA]>, clip?: Batch['clip']): Batch {
  const w = createWriter('rect')
  for (const [x, y, width, height, c] of items) pushRect(w, x, y, width, height, c)
  return finishBatch(w, clip ? { clip } : {})
}

describe.runIf(gpuDevice)('renderFrame', () => {
  const device = gpuDevice as GPUDevice

  it('只有背景', async () => {
    const frame = await renderFrame(device, list(8, 8, []))
    expect(frame.pixels.every((v) => v === 255)).toBe(true)
  })

  it('rect 落在像素边界上时内部纯色、外部背景', async () => {
    const frame = await renderFrame(device, list(10, 10, [rects([[2, 2, 4, 4, RED]])]))
    expect(pixelAt(frame, 2, 2)).toEqual([255, 0, 0, 255])
    expect(pixelAt(frame, 5, 5)).toEqual([255, 0, 0, 255])
    expect(pixelAt(frame, 6, 6)).toEqual([255, 255, 255, 255])
  })

  it('circle 圆心纯色、角落背景、边缘半透明', async () => {
    const w = createWriter('circle')
    pushCircle(w, 16, 16, 8, RED)
    const frame = await renderFrame(device, list(32, 32, [finishBatch(w)]))
    expect(pixelAt(frame, 16, 16)).toEqual([255, 0, 0, 255])
    expect(pixelAt(frame, 1, 1)).toEqual([255, 255, 255, 255])
    // 45° 方向的边缘像素：中心距圆心 5.5√2 ≈ 7.78，落在半径 8 的 1px 过渡带内
    const edge = pixelAt(frame, 21, 21)[1]
    expect(edge).toBeGreaterThan(0)
    expect(edge).toBeLessThan(255)
  })

  it('segment 按宽度覆盖', async () => {
    const w = createWriter('segment')
    pushSegment(w, 2, 5, 18, 5, 2, RED)
    const frame = await renderFrame(device, list(20, 10, [finishBatch(w)]))
    expect(pixelAt(frame, 10, 4)).toEqual([255, 0, 0, 255])
    expect(pixelAt(frame, 10, 5)).toEqual([255, 0, 0, 255])
    expect(pixelAt(frame, 10, 7)).toEqual([255, 255, 255, 255])
  })

  it('trapezoid 覆盖上下沿之间', async () => {
    const w = createWriter('trapezoid')
    pushTrapezoid(w, 0, 0, 10, 20, 10, 10, RED)
    const frame = await renderFrame(device, list(20, 10, [finishBatch(w)]))
    expect(pixelAt(frame, 2, 7)).toEqual([255, 0, 0, 255])
    expect(pixelAt(frame, 17, 2)).toEqual([255, 255, 255, 255])
  })

  it('scale=2 时输出尺寸翻倍，坐标按逻辑像素', async () => {
    const frame = await renderFrame(device, list(10, 10, [rects([[2, 2, 4, 4, RED]])]), {
      scale: 2,
    })
    expect([frame.width, frame.height]).toEqual([20, 20])
    expect(pixelAt(frame, 5, 5)).toEqual([255, 0, 0, 255])
    expect(pixelAt(frame, 11, 11)).toEqual([255, 0, 0, 255])
    expect(pixelAt(frame, 13, 13)).toEqual([255, 255, 255, 255])
  })

  it('clip 之外不绘制', async () => {
    const frame = await renderFrame(
      device,
      list(10, 10, [rects([[0, 0, 10, 10, RED]], { x: 0, y: 0, width: 5, height: 10 })])
    )
    expect(pixelAt(frame, 2, 5)).toEqual([255, 0, 0, 255])
    expect(pixelAt(frame, 7, 5)).toEqual([255, 255, 255, 255])
  })

  it('半透明按 normal 混合，后画的批次在上面', async () => {
    const frame = await renderFrame(
      device,
      list(10, 10, [rects([[0, 0, 10, 10, [1, 0, 0, 0.5]]]), rects([[5, 0, 5, 10, BLUE]])])
    )
    const [r, g, b] = pixelAt(frame, 2, 2)
    expect(r).toBe(255)
    expect(Math.abs(g - 128)).toBeLessThanOrEqual(1)
    expect(Math.abs(b - 128)).toBeLessThanOrEqual(1)
    expect(pixelAt(frame, 7, 2)).toEqual([0, 0, 255, 255])
  })

  it('空批次和 layerOpacity=0 的批次被跳过', async () => {
    const hidden = { ...rects([[0, 0, 10, 10, RED]]), layerOpacity: 0 }
    const frame = await renderFrame(device, list(10, 10, [rects([]), hidden]))
    expect(frame.pixels.every((v) => v === 255)).toBe(true)
  })

  it('同一输入两次渲染逐字节一致', async () => {
    const w = createWriter('circle')
    for (let i = 0; i < 500; i++)
      pushCircle(w, (i * 37) % 200, (i * 91) % 100, 3, [i / 500, 0.4, 0.8, 0.5])
    const scene = list(200, 100, [finishBatch(w)])
    const a = await renderFrame(device, scene, { scale: 2 })
    const b = await renderFrame(device, scene, { scale: 2 })
    expect(Buffer.from(a.pixels).equals(Buffer.from(b.pixels))).toBe(true)
  })

  it('非法 scale 和超限尺寸报 E101', async () => {
    await expect(renderFrame(device, list(10, 10, []), { scale: 0 })).rejects.toBeInstanceOf(
      InkgpuError
    )
    await expect(renderFrame(device, list(100_000, 10, []))).rejects.toMatchObject({ code: 'E101' })
  })
})

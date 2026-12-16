import { describe, expect, it } from 'vitest'
import { renderFrame } from '../../src/gpu/frame-renderer.js'
import { gpuDevice } from '../gpu.js'
import { compareGolden, MAX_DIFF_RATIO } from './golden.js'
import { SCENES } from './scenes.js'

describe.runIf(gpuDevice)(`黄金图（${process.platform}）`, () => {
  const device = gpuDevice as GPUDevice

  it.each(Object.keys(SCENES))('%s', async (name) => {
    const scene = SCENES[name]?.()
    if (!scene) throw new Error(`未知场景 ${name}`)
    const frame = await renderFrame(device, scene.list, { scale: scene.scale })
    expect(await compareGolden(name, frame)).toBeLessThanOrEqual(MAX_DIFF_RATIO)
  })
})

import { describe, expect, it } from 'vitest'
import { gpuDevice } from '../../../test/gpu.js'
import type { PrimitiveKind } from '../../display/types.js'
import { InkgpuError } from '../../errors.js'
import { compileShader, getPipelineCache } from '../pipelines.js'

const KINDS: PrimitiveKind[] = ['rect', 'circle', 'segment', 'trapezoid']

describe.runIf(gpuDevice)('pipelines', () => {
  const device = gpuDevice as GPUDevice

  it.each(KINDS)('%s 管线编译无错误、无校验错误', async (kind) => {
    device.pushErrorScope('validation')
    const entry = await getPipelineCache(device).primitive(kind)
    expect(await device.popErrorScope()).toBeNull()
    expect(entry.pipeline).toBeDefined()
  })

  it('同一 device 上同一 kind 只编译一次', async () => {
    const cache = getPipelineCache(device)
    expect(getPipelineCache(device)).toBe(cache)
    expect(await cache.primitive('rect')).toBe(await cache.primitive('rect'))
  })

  it('WGSL 语法错误抛 E302，并带行号', async () => {
    const error = await compileShader(device, '@vertex fn main( {', 'broken').catch(
      (e: unknown) => e
    )
    expect(error).toBeInstanceOf(InkgpuError)
    expect((error as InkgpuError).code).toBe('E302')
    expect((error as InkgpuError).message).toMatch(/broken 的 WGSL 编译失败：1:/)
  })
})

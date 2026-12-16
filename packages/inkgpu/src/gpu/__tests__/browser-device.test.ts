import { describe, expect, it } from 'vitest'
import { InkgpuError } from '../../errors.js'
import { createBrowserGpu } from '../browser-device.js'

describe('createBrowserGpu', () => {
  it('没有 navigator.gpu 时抛 E301（Node 环境即是如此）', async () => {
    const error = await createBrowserGpu().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(InkgpuError)
    expect((error as InkgpuError).code).toBe('E301')
  })
})

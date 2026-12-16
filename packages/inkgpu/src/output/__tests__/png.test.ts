import { describe, expect, it } from 'vitest'
import { decodePNG, encodePNG } from '../png.js'

describe('PNG 编解码', () => {
  it('不透明像素往返无损', async () => {
    const pixels = new Uint8Array(3 * 2 * 4)
    for (let i = 0; i < pixels.length; i += 4) pixels.set([i * 9, 255 - i * 9, 17, 255], i)
    const png = await encodePNG({ width: 3, height: 2, pixels })
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG')
    const decoded = await decodePNG(png)
    expect([decoded.width, decoded.height]).toEqual([3, 2])
    expect(Array.from(decoded.pixels)).toEqual(Array.from(pixels))
  })
})

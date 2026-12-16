import { describe, expect, it } from 'vitest'
import { splitRanges, toScissor } from '../batch-draw.js'

describe('toScissor', () => {
  it('省略 clip 时覆盖整个画布', () => {
    expect(toScissor(undefined, 2, 200, 100)).toEqual([0, 0, 200, 100])
  })
  it('按 scale 换算并向外取整', () => {
    expect(toScissor({ x: 1.2, y: 2.6, width: 3, height: 4 }, 2, 200, 100)).toEqual([2, 5, 7, 9])
  })
  it('裁到画布内，完全在外时宽高为 0', () => {
    expect(toScissor({ x: -10, y: -10, width: 20, height: 20 }, 1, 50, 50)).toEqual([0, 0, 10, 10])
    expect(toScissor({ x: 60, y: 0, width: 10, height: 10 }, 1, 50, 50)).toEqual([50, 0, 0, 10])
  })
})

describe('splitRanges', () => {
  it('不超过上限时只有一段', () => {
    expect(splitRanges(10, 32, 1024)).toEqual([[0, 10]])
  })
  it('超过上限时按整实例切分', () => {
    expect(splitRanges(10, 32, 100)).toEqual([
      [0, 3],
      [3, 6],
      [6, 9],
      [9, 10],
    ])
  })
  it('0 个实例没有分段', () => {
    expect(splitRanges(0, 32, 100)).toEqual([])
  })
})

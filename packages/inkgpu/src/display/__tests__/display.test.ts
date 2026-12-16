import { describe, expect, it } from 'vitest'
import { InkgpuError } from '../../errors.js'
import {
  createWriter,
  finishBatch,
  pushCircle,
  pushRect,
  pushSegment,
  pushTrapezoid,
} from '../builders.js'
import { parseColor } from '../color.js'
import { type DisplayList, instanceCount } from '../types.js'
import { validateDisplayList } from '../validate.js'

const RED = [1, 0, 0, 1] as const

describe('parseColor', () => {
  it('解析十六进制、颜色名、rgba，opacity 相乘', () => {
    expect(parseColor('#ff0000')).toEqual([1, 0, 0, 1])
    expect(parseColor('steelblue')).toEqual([70 / 255, 130 / 255, 180 / 255, 1])
    expect(parseColor('rgba(255, 0, 0, 0.5)', 0.5)).toEqual([1, 0, 0, 0.25])
  })
  it('transparent 解析为全 0，非法字符串返回 null', () => {
    expect(parseColor('transparent')).toEqual([0, 0, 0, 0])
    expect(parseColor('region')).toBeNull()
    expect(parseColor('none')).toBeNull()
  })
  it('越界分量被截断', () => {
    expect(parseColor('rgb(300, -5, 0)')).toEqual([1, 0, 0, 1])
  })
})

describe('builders', () => {
  it('按布局写入四种图元', () => {
    const r = createWriter('rect')
    pushRect(r, 1, 2, 3, 4, RED)
    expect(Array.from(finishBatch(r).instances)).toEqual([1, 2, 3, 4, 1, 0, 0, 1])
    const c = createWriter('circle')
    pushCircle(c, 5, 6, 7, RED)
    expect(Array.from(finishBatch(c).instances)).toEqual([5, 6, 7, 1, 0, 0, 1])
    const s = createWriter('segment')
    pushSegment(s, 1, 2, 3, 4, 5, RED)
    expect(Array.from(finishBatch(s).instances)).toEqual([1, 2, 3, 4, 5, 1, 0, 0, 1])
    const t = createWriter('trapezoid')
    pushTrapezoid(t, 1, 2, 3, 4, 5, 6, RED)
    expect(Array.from(finishBatch(t).instances)).toEqual([1, 2, 3, 4, 5, 6, 1, 0, 0, 1])
  })
  it('容量不足时扩容，数据不丢', () => {
    const w = createWriter('circle', 1)
    for (let i = 0; i < 100; i++) pushCircle(w, i, i, 1, RED)
    const batch = finishBatch(w, { layerOpacity: 0.5 })
    expect(instanceCount(batch)).toBe(100)
    expect(batch.instances[99 * 7]).toBe(99)
    expect(batch.layerOpacity).toBe(0.5)
  })
})

describe('validateDisplayList', () => {
  const base = (): DisplayList => ({ width: 10, height: 10, background: [1, 1, 1, 1], batches: [] })
  const codeOf = (list: DisplayList): string | undefined => {
    try {
      validateDisplayList(list)
      return undefined
    } catch (error) {
      expect(error).toBeInstanceOf(InkgpuError)
      expect((error as InkgpuError).hint.length).toBeGreaterThan(0)
      return (error as InkgpuError).code
    }
  }
  it('合法列表通过', () => expect(codeOf(base())).toBeUndefined())
  it('尺寸非正整数报 E101', () => expect(codeOf({ ...base(), width: 10.5 })).toBe('E101'))
  it('背景半透明报 E101', () =>
    expect(codeOf({ ...base(), background: [1, 1, 1, 0.5] })).toBe('E101'))
  it('实例长度不对齐报 E101', () => {
    expect(codeOf({ ...base(), batches: [{ kind: 'rect', instances: new Float32Array(7) }] })).toBe(
      'E101'
    )
  })
  it('未知图元类型报 E101', () => {
    const batch = {
      kind: 'glyph',
      instances: new Float32Array(0),
    } as unknown as DisplayList['batches'][number]
    expect(codeOf({ ...base(), batches: [batch] })).toBe('E101')
  })
  it('layerOpacity 越界报 E101', () => {
    expect(
      codeOf({
        ...base(),
        batches: [{ kind: 'rect', instances: new Float32Array(0), layerOpacity: 2 }],
      })
    ).toBe('E101')
  })
  it('clip 含 NaN 报 E101', () => {
    const clip = { x: 0, y: 0, width: Number.NaN, height: 1 }
    expect(
      codeOf({ ...base(), batches: [{ kind: 'rect', instances: new Float32Array(0), clip }] })
    ).toBe('E101')
  })
})

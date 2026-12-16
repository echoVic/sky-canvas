// 黄金图场景：纯函数，Node（Dawn）和浏览器（Chromium）用同一份，保证两端输入一致。
import {
  createWriter,
  finishBatch,
  pushCircle,
  pushRect,
  pushSegment,
  pushTrapezoid,
} from '../../src/display/builders.js'
import type { DisplayList, RGBA } from '../../src/display/types.js'

export interface GoldenScene {
  list: DisplayList
  scale: number
}

const WHITE: RGBA = [1, 1, 1, 1]
const BLUE: RGBA = [0.27, 0.51, 0.71, 1]
const ORANGE: RGBA = [1, 0.5, 0.05, 1]
const DARK: RGBA = [0.1, 0.1, 0.1, 1]

function mulberry32(seed: number): () => number {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function primitives(): DisplayList {
  const rect = createWriter('rect')
  pushRect(rect, 10, 10, 60, 40, BLUE)
  const circle = createWriter('circle')
  pushCircle(circle, 120, 30, 22, ORANGE)
  const segment = createWriter('segment')
  pushSegment(segment, 10, 70, 150, 110, 3, DARK)
  const trapezoid = createWriter('trapezoid')
  pushTrapezoid(trapezoid, 10, 80, 115, 70, 95, 115, [0.3, 0.7, 0.4, 1])
  return {
    width: 160,
    height: 120,
    background: WHITE,
    batches: [finishBatch(rect), finishBatch(trapezoid), finishBatch(circle), finishBatch(segment)],
  }
}

function blendOrder(): DisplayList {
  const rects = createWriter('rect')
  pushRect(rects, 10, 10, 80, 80, [0.9, 0.1, 0.1, 0.6])
  pushRect(rects, 50, 30, 80, 80, [0.1, 0.1, 0.9, 0.6])
  const dots = createWriter('circle')
  for (let i = 0; i < 5; i++) pushCircle(dots, 30 + i * 25, 60, 18, [0.1, 0.7, 0.2, 0.35])
  return {
    width: 160,
    height: 120,
    background: WHITE,
    batches: [finishBatch(rects), finishBatch(dots)],
  }
}

function clip(): DisplayList {
  const dots = createWriter('circle')
  for (let i = 0; i < 6; i++) pushCircle(dots, 20 + i * 25, 60, 20, BLUE)
  const frame = createWriter('segment')
  for (const [x1, y1, x2, y2] of [
    [30, 30, 130, 30],
    [130, 30, 130, 90],
    [130, 90, 30, 90],
    [30, 90, 30, 30],
  ]) {
    pushSegment(frame, x1 ?? 0, y1 ?? 0, x2 ?? 0, y2 ?? 0, 1, DARK)
  }
  return {
    width: 160,
    height: 120,
    background: WHITE,
    batches: [
      finishBatch(dots, { clip: { x: 30, y: 30, width: 100, height: 60 } }),
      finishBatch(frame),
    ],
  }
}

function layerOpacity(): DisplayList {
  const band = createWriter('rect')
  pushRect(band, 0, 50, 160, 20, ORANGE)
  const line = createWriter('segment')
  const points = [
    [10, 100],
    [40, 20],
    [70, 100],
    [100, 20],
    [130, 100],
    [150, 60],
  ]
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i - 1] ?? [0, 0]
    const [x2, y2] = points[i] ?? [0, 0]
    pushSegment(line, x1 ?? 0, y1 ?? 0, x2 ?? 0, y2 ?? 0, 8, DARK)
  }
  return {
    width: 160,
    height: 120,
    background: WHITE,
    batches: [finishBatch(band), finishBatch(line, { layerOpacity: 0.5 })],
  }
}

/** 两层堆叠面积：每层由逐段梯形组成。 */
function stackedArea(): DisplayList {
  const lower = createWriter('trapezoid')
  const upper = createWriter('trapezoid')
  const base = 110
  const a = (x: number) => 30 + 15 * Math.sin(x / 20)
  const b = (x: number) => 20 + 10 * Math.cos(x / 15)
  for (let x = 0; x < 160; x += 10) {
    const x1 = x + 10
    pushTrapezoid(lower, x, base - a(x), base, x1, base - a(x1), base, BLUE)
    pushTrapezoid(
      upper,
      x,
      base - a(x) - b(x),
      base - a(x),
      x1,
      base - a(x1) - b(x1),
      base - a(x1),
      ORANGE
    )
  }
  return {
    width: 160,
    height: 120,
    background: WHITE,
    batches: [finishBatch(lower), finishBatch(upper)],
  }
}

function scatter(): DisplayList {
  const random = mulberry32(7)
  const dots = createWriter('circle', 20_000)
  for (let i = 0; i < 20_000; i++) {
    const x = random() * 320
    const y = 120 + Math.sin(x / 40) * 60 + (random() - 0.5) * 80
    pushCircle(dots, x, y, 1.5, [0.27, 0.51, 0.71, 0.3])
  }
  return { width: 320, height: 240, background: WHITE, batches: [finishBatch(dots)] }
}

export const SCENES: Record<string, () => GoldenScene> = {
  primitives: () => ({ list: primitives(), scale: 1 }),
  'primitives@2x': () => ({ list: primitives(), scale: 2 }),
  'blend-order': () => ({ list: blendOrder(), scale: 1 }),
  clip: () => ({ list: clip(), scale: 1 }),
  'layer-opacity': () => ({ list: layerOpacity(), scale: 1 }),
  'stacked-area': () => ({ list: stackedArea(), scale: 1 }),
  'scatter-20k': () => ({ list: scatter(), scale: 1 }),
}

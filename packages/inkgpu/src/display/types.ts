/** RGBA 颜色，各分量 0~1，非预乘 alpha。 */
export type RGBA = readonly [number, number, number, number]

/** M0 支持的图元；M1 加 glyph，M2 加 custom。 */
export type PrimitiveKind = 'rect' | 'circle' | 'segment' | 'trapezoid'

/**
 * 每个实例占用的 float 数，与 gpu/pipelines.ts 的顶点布局一一对应：
 * - rect:      x, y, width, height, r, g, b, a
 * - circle:    cx, cy, radius, r, g, b, a
 * - segment:   x1, y1, x2, y2, width, r, g, b, a
 * - trapezoid: x0, y0top, y0bottom, x1, y1top, y1bottom, r, g, b, a
 */
export const STRIDE: Readonly<Record<PrimitiveKind, number>> = {
  rect: 8,
  circle: 7,
  segment: 9,
  trapezoid: 10,
}

/** 逻辑像素坐标系：原点在左上角，y 向下。 */
export interface ClipRect {
  x: number
  y: number
  width: number
  height: number
}

export interface Batch {
  kind: PrimitiveKind
  instances: Float32Array
  /** 只在该矩形内绘制（scissor） */
  clip?: ClipRect
  /** 0~1：整批先画到透明图层，再整体乘以该值合成（SVG 的组透明度语义）；省略即直接绘制 */
  layerOpacity?: number
}

/** 一张图的完整绘制描述：按数组顺序绘制，后画的在上面。 */
export interface DisplayList {
  /** 逻辑宽高（正整数）；输出像素 = 逻辑尺寸 × scale */
  width: number
  height: number
  /** M0 要求不透明（alpha = 1） */
  background: RGBA
  batches: Batch[]
}

/** 批次中的实例数。 */
export function instanceCount(batch: Batch): number {
  return batch.instances.length / STRIDE[batch.kind]
}

import { type Batch, type ClipRect, type PrimitiveKind, type RGBA, STRIDE } from './types.js'

/** 按实例追加数据的写入器；容量不够时按 2 倍扩容。K 让 pushXxx 在编译期就检查图元类型。 */
export interface BatchWriter<K extends PrimitiveKind> {
  readonly kind: K
  data: Float32Array
  /** 已写入的 float 数 */
  length: number
}

export interface BatchOptions {
  clip?: ClipRect
  layerOpacity?: number
}

export function createWriter<K extends PrimitiveKind>(kind: K, capacity = 64): BatchWriter<K> {
  return { kind, data: new Float32Array(Math.max(1, capacity) * STRIDE[kind]), length: 0 }
}

/** 为一个实例腾出空间，返回写入起点。 */
function reserve(writer: BatchWriter<PrimitiveKind>): number {
  const stride = STRIDE[writer.kind]
  if (writer.length + stride > writer.data.length) {
    const grown = new Float32Array(Math.max(writer.data.length * 2, stride))
    grown.set(writer.data.subarray(0, writer.length))
    writer.data = grown
  }
  const offset = writer.length
  writer.length += stride
  return offset
}

function writeColor(data: Float32Array, at: number, c: RGBA): void {
  data[at] = c[0]
  data[at + 1] = c[1]
  data[at + 2] = c[2]
  data[at + 3] = c[3]
}

export function pushRect(
  w: BatchWriter<'rect'>,
  x: number,
  y: number,
  width: number,
  height: number,
  c: RGBA
): void {
  const o = reserve(w)
  const d = w.data
  d[o] = x
  d[o + 1] = y
  d[o + 2] = width
  d[o + 3] = height
  writeColor(d, o + 4, c)
}

export function pushCircle(
  w: BatchWriter<'circle'>,
  cx: number,
  cy: number,
  r: number,
  c: RGBA
): void {
  const o = reserve(w)
  const d = w.data
  d[o] = cx
  d[o + 1] = cy
  d[o + 2] = r
  writeColor(d, o + 3, c)
}

export function pushSegment(
  w: BatchWriter<'segment'>,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  c: RGBA
): void {
  const o = reserve(w)
  const d = w.data
  d[o] = x1
  d[o + 1] = y1
  d[o + 2] = x2
  d[o + 3] = y2
  d[o + 4] = width
  writeColor(d, o + 5, c)
}

/** 两条竖边的梯形：左边 x0 从 y0top 到 y0bottom，右边 x1 从 y1top 到 y1bottom。面积图的一段。 */
export function pushTrapezoid(
  w: BatchWriter<'trapezoid'>,
  x0: number,
  y0top: number,
  y0bottom: number,
  x1: number,
  y1top: number,
  y1bottom: number,
  c: RGBA
): void {
  const o = reserve(w)
  const d = w.data
  d[o] = x0
  d[o + 1] = y0top
  d[o + 2] = y0bottom
  d[o + 3] = x1
  d[o + 4] = y1top
  d[o + 5] = y1bottom
  writeColor(d, o + 6, c)
}

/** 结束写入，得到批次。返回的 instances 是视图（不复制），之后不要再往 writer 里写。 */
export function finishBatch<K extends PrimitiveKind>(
  w: BatchWriter<K>,
  options: BatchOptions = {}
): Batch {
  return { kind: w.kind, instances: w.data.subarray(0, w.length), ...options }
}

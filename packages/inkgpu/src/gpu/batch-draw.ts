import { type Batch, type ClipRect, instanceCount, STRIDE } from '../display/types.js'
import type { PipelineCache, PrimitivePipeline } from './pipelines.js'

/** 物理像素的 scissor 矩形 [x, y, width, height]。 */
export type Scissor = readonly [number, number, number, number]

/** 逻辑 clip → 物理 scissor：向外取整并裁到画布内；省略 clip 即整个画布。 */
export function toScissor(
  clip: ClipRect | undefined,
  scale: number,
  width: number,
  height: number
): Scissor {
  if (!clip) return [0, 0, width, height]
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max)
  const x0 = clamp(Math.floor(clip.x * scale), width)
  const y0 = clamp(Math.floor(clip.y * scale), height)
  const x1 = clamp(Math.ceil((clip.x + clip.width) * scale), width)
  const y1 = clamp(Math.ceil((clip.y + clip.height) * scale), height)
  return [x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0)]
}

/** 把 count 个实例切成若干段，每段字节数不超过 maxBytes（单个 GPUBuffer 有 maxBufferSize 上限）。 */
export function splitRanges(
  count: number,
  strideBytes: number,
  maxBytes: number
): Array<[number, number]> {
  const per = Math.max(1, Math.floor(maxBytes / strideBytes))
  const ranges: Array<[number, number]> = []
  for (let start = 0; start < count; start += per)
    ranges.push([start, Math.min(count, start + per)])
  return ranges
}

export interface UploadedBatch {
  batch: Batch
  pipeline: PrimitivePipeline
  scissor: Scissor
  chunks: Array<{ buffer: GPUBuffer; count: number }>
}

/** 上传批次的实例数据；超过 maxBufferSize 时拆成多个缓冲。 */
export function uploadBatch(
  device: GPUDevice,
  batch: Batch,
  pipeline: PrimitivePipeline,
  scissor: Scissor
): UploadedBatch {
  const stride = STRIDE[batch.kind]
  const ranges = splitRanges(instanceCount(batch), stride * 4, device.limits.maxBufferSize)
  const chunks = ranges.map(([start, end]) => {
    const data = batch.instances.subarray(start * stride, end * stride)
    const buffer = device.createBuffer({
      size: data.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    })
    device.queue.writeBuffer(buffer, 0, data)
    return { buffer, count: end - start }
  })
  return { batch, pipeline, scissor, chunks }
}

/** 在当前 pass 里画一个已上传的批次（每个 chunk 一次 instanced draw）。 */
export function drawBatch(
  pass: GPURenderPassEncoder,
  cache: PipelineCache,
  bindGroup: GPUBindGroup,
  uploaded: UploadedBatch
): void {
  pass.setPipeline(uploaded.pipeline.pipeline)
  pass.setBindGroup(0, bindGroup)
  pass.setVertexBuffer(0, uploaded.pipeline.quad)
  pass.setIndexBuffer(cache.indexBuffer, 'uint16')
  pass.setScissorRect(...uploaded.scissor)
  for (const chunk of uploaded.chunks) {
    pass.setVertexBuffer(1, chunk.buffer)
    pass.drawIndexed(6, chunk.count)
  }
}

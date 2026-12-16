import { type DisplayList, instanceCount, type PrimitiveKind } from '../display/types.js'
import { validateDisplayList } from '../display/validate.js'
import { InkgpuError } from '../errors.js'
import { drawBatch, toScissor, type UploadedBatch, uploadBatch } from './batch-draw.js'
import {
  beginLayerPass,
  createLayerTargets,
  drawComposite,
  getCompositePipeline,
  type LayerTargets,
} from './layer-compositor.js'
import { getPipelineCache, SAMPLE_COUNT, TARGET_FORMAT } from './pipelines.js'
import { readTexturePixels } from './readback.js'
import { frameUniforms, UNIFORM_BYTES } from './shaders/common.js'

export interface RenderOptions {
  /** 输出像素倍率（高清图用 2），默认 1 */
  scale?: number
}

/** 读回的帧：物理像素尺寸 + 紧凑 RGBA（不透明，非预乘）。 */
export interface RenderedFrame {
  width: number
  height: number
  pixels: Uint8Array
}

function physicalSize(device: GPUDevice, list: DisplayList, scale: number): [number, number] {
  if (!(scale > 0) || !Number.isFinite(scale)) {
    throw new InkgpuError('E101', `scale 必须是正数，当前 ${scale}`, '常用 1 或 2')
  }
  const width = Math.round(list.width * scale)
  const height = Math.round(list.height * scale)
  const max = device.limits.maxTextureDimension2D
  if (width > max || height > max) {
    throw new InkgpuError(
      'E101',
      `输出 ${width}×${height} 超过 GPU 上限 ${max}`,
      '减小 width/height 或 scale'
    )
  }
  return [width, height]
}

/** 把显示列表画到离屏纹理并读回像素。可在 Node（Dawn）和浏览器中使用，只依赖传入的 device。 */
export async function renderFrame(
  device: GPUDevice,
  list: DisplayList,
  options: RenderOptions = {}
): Promise<RenderedFrame> {
  validateDisplayList(list)
  const scale = options.scale ?? 1
  const [width, height] = physicalSize(device, list, scale)
  const disposables: Array<{ destroy(): void }> = []
  const track = <T extends { destroy(): void }>(resource: T): T => {
    disposables.push(resource)
    return resource
  }
  // 只在 pushErrorScope 之后为 true；成功路径在 popErrorScope 之前置 false，保证只弹出一次
  let scopeOpen = false
  try {
    const cache = getPipelineCache(device)
    const visible = list.batches.filter((b) => instanceCount(b) > 0 && b.layerOpacity !== 0)
    const kinds = new Set<PrimitiveKind>(visible.map((b) => b.kind))
    const pipelines = new Map(
      await Promise.all([...kinds].map(async (k) => [k, await cache.primitive(k)] as const))
    )
    const needsLayer = visible.some((b) => b.layerOpacity !== undefined && b.layerOpacity < 1)
    const composite = needsLayer ? await getCompositePipeline(device) : undefined

    const usage = GPUTextureUsage.RENDER_ATTACHMENT
    const size = [width, height]
    const msaa = track(
      device.createTexture({ size, format: TARGET_FORMAT, sampleCount: SAMPLE_COUNT, usage })
    )
    const resolve = track(
      device.createTexture({ size, format: TARGET_FORMAT, usage: usage | GPUTextureUsage.COPY_SRC })
    )
    const uniform = track(
      device.createBuffer({
        size: UNIFORM_BYTES,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      })
    )
    device.queue.writeBuffer(uniform, 0, frameUniforms(list.width, list.height, scale))
    const bindGroup = device.createBindGroup({
      layout: cache.uniformLayout,
      entries: [{ binding: 0, resource: { buffer: uniform } }],
    })
    let layer: LayerTargets | undefined
    if (needsLayer) {
      layer = createLayerTargets(device, width, height)
      track(layer.msaa)
      track(layer.resolve)
    }

    device.pushErrorScope('validation')
    scopeOpen = true
    const encoder = device.createCommandEncoder()
    const [r, g, b] = list.background
    const beginMain = (loadOp: GPULoadOp) =>
      encoder.beginRenderPass({
        colorAttachments: [
          {
            view: msaa.createView(),
            resolveTarget: resolve.createView(),
            loadOp,
            storeOp: 'store',
            clearValue: { r, g, b, a: 1 },
          },
        ],
      })
    let pass = beginMain('clear')
    for (const batch of visible) {
      const pipeline = pipelines.get(batch.kind)
      if (!pipeline) continue
      const uploaded: UploadedBatch = uploadBatch(
        device,
        batch,
        pipeline,
        toScissor(batch.clip, scale, width, height)
      )
      for (const chunk of uploaded.chunks) track(chunk.buffer)
      if (uploaded.scissor[2] === 0 || uploaded.scissor[3] === 0) continue
      if (layer && composite && batch.layerOpacity !== undefined && batch.layerOpacity < 1) {
        pass.end()
        const layerPass = beginLayerPass(encoder, layer)
        drawBatch(layerPass, cache, bindGroup, uploaded)
        layerPass.end()
        pass = beginMain('load')
        track(drawComposite(device, pass, composite, layer, batch.layerOpacity))
      } else {
        drawBatch(pass, cache, bindGroup, uploaded)
      }
    }
    pass.end()
    device.queue.submit([encoder.finish()])
    scopeOpen = false
    const error = await device.popErrorScope()
    if (error) throw new Error(`inkgpu 内部错误（GPU 校验失败）：${error.message}`)
    return { width, height, pixels: await readTexturePixels(device, resolve) }
  } finally {
    // 异常路径：弹出错误作用域但丢弃结果，原始异常仍然抛出
    if (scopeOpen) await device.popErrorScope().catch(() => null)
    for (const resource of disposables) resource.destroy()
  }
}

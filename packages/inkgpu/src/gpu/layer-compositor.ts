import { compileShader, SAMPLE_COUNT, TARGET_FORMAT } from './pipelines.js'
import { COMPOSITE_WGSL } from './shaders/composite.js'

const PREMULTIPLIED_BLEND: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
}

export interface CompositePipeline {
  pipeline: GPURenderPipeline
  layout: GPUBindGroupLayout
}

const composites = new WeakMap<GPUDevice, Promise<CompositePipeline>>()

async function buildComposite(device: GPUDevice): Promise<CompositePipeline> {
  const module = await compileShader(device, COMPOSITE_WGSL, 'composite')
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
    ],
  })
  const pipeline = await device.createRenderPipelineAsync({
    label: 'inkgpu composite',
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'vs_main' },
    fragment: {
      module,
      entryPoint: 'fs_main',
      targets: [{ format: TARGET_FORMAT, blend: PREMULTIPLIED_BLEND }],
    },
    primitive: { topology: 'triangle-list' },
    multisample: { count: SAMPLE_COUNT },
  })
  return { pipeline, layout }
}

export function getCompositePipeline(device: GPUDevice): Promise<CompositePipeline> {
  let entry = composites.get(device)
  if (!entry) {
    entry = buildComposite(device)
    composites.set(device, entry)
  }
  return entry
}

/** 图层的 MSAA 纹理与 resolve 纹理；同一帧内多个图层批次复用（每次绘制前清空）。 */
export interface LayerTargets {
  msaa: GPUTexture
  resolve: GPUTexture
}

export function createLayerTargets(device: GPUDevice, width: number, height: number): LayerTargets {
  const usage = GPUTextureUsage.RENDER_ATTACHMENT
  return {
    msaa: device.createTexture({
      size: [width, height],
      format: TARGET_FORMAT,
      sampleCount: SAMPLE_COUNT,
      usage,
    }),
    resolve: device.createTexture({
      size: [width, height],
      format: TARGET_FORMAT,
      usage: usage | GPUTextureUsage.TEXTURE_BINDING,
    }),
  }
}

/** 开一个清成全透明的图层 pass；调用方在里面画批次后 end()。 */
export function beginLayerPass(
  encoder: GPUCommandEncoder,
  layer: LayerTargets
): GPURenderPassEncoder {
  return encoder.beginRenderPass({
    colorAttachments: [
      {
        view: layer.msaa.createView(),
        resolveTarget: layer.resolve.createView(),
        loadOp: 'clear',
        storeOp: 'discard',
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
      },
    ],
  })
}

/** 在主画布的 pass 里把图层乘 opacity 合成上去。返回的 uniform 缓冲由调用方在帧结束后销毁。 */
export function drawComposite(
  device: GPUDevice,
  pass: GPURenderPassEncoder,
  composite: CompositePipeline,
  layer: LayerTargets,
  opacity: number
): GPUBuffer {
  const uniform = device.createBuffer({
    size: 16,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  device.queue.writeBuffer(uniform, 0, new Float32Array([opacity, 0, 0, 0]))
  const bindGroup = device.createBindGroup({
    layout: composite.layout,
    entries: [
      { binding: 0, resource: layer.resolve.createView() },
      { binding: 1, resource: { buffer: uniform } },
    ],
  })
  pass.setPipeline(composite.pipeline)
  pass.setBindGroup(0, bindGroup)
  pass.setScissorRect(0, 0, layer.resolve.width, layer.resolve.height)
  pass.draw(3)
  return uniform
}

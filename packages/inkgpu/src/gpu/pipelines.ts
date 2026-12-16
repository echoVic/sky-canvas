import { type PrimitiveKind, STRIDE } from '../display/types.js'
import { InkgpuError } from '../errors.js'
import { CIRCLE_FRAGMENT, CIRCLE_VERTEX } from './shaders/circle.js'
import { BASIC_FRAGMENT } from './shaders/common.js'
import { RECT_VERTEX } from './shaders/rect.js'
import { SEGMENT_VERTEX } from './shaders/segment.js'
import { TRAPEZOID_VERTEX } from './shaders/trapezoid.js'

/** 用 rgba8unorm 而不是 -srgb，混合观感与浏览器里的 SVG/Canvas 一致（设计方案 §5.4）。 */
export const TARGET_FORMAT: GPUTextureFormat = 'rgba8unorm'
export const SAMPLE_COUNT = 4

/** 普通 alpha 混合（与旧包 normal 混合模式相同）；画到透明图层时结果是预乘 alpha。 */
export const NORMAL_BLEND: GPUBlendState = {
  color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
}

const attr = (
  shaderLocation: number,
  offset: number,
  format: GPUVertexFormat
): GPUVertexAttribute => ({
  shaderLocation,
  offset,
  format,
})

const UNIT_QUAD = [0, 0, 1, 0, 1, 1, 0, 1]

interface KindSpec {
  vertex: string
  fragment: string
  /** 4 个顶点的 x,y，按 [0,1,2, 0,2,3] 组成两个三角形 */
  quad: readonly number[]
  attributes: GPUVertexAttribute[]
}

const SPECS: Record<PrimitiveKind, KindSpec> = {
  rect: {
    vertex: RECT_VERTEX,
    fragment: BASIC_FRAGMENT,
    quad: UNIT_QUAD,
    attributes: [attr(1, 0, 'float32x2'), attr(2, 8, 'float32x2'), attr(3, 16, 'float32x4')],
  },
  circle: {
    vertex: CIRCLE_VERTEX,
    fragment: CIRCLE_FRAGMENT,
    quad: [-1, -1, 1, -1, 1, 1, -1, 1],
    attributes: [attr(1, 0, 'float32x2'), attr(2, 8, 'float32'), attr(3, 12, 'float32x4')],
  },
  segment: {
    vertex: SEGMENT_VERTEX,
    fragment: BASIC_FRAGMENT,
    quad: [0, -0.5, 1, -0.5, 1, 0.5, 0, 0.5],
    attributes: [
      attr(1, 0, 'float32x2'),
      attr(2, 8, 'float32x2'),
      attr(3, 16, 'float32'),
      attr(4, 20, 'float32x4'),
    ],
  },
  trapezoid: {
    vertex: TRAPEZOID_VERTEX,
    fragment: BASIC_FRAGMENT,
    quad: UNIT_QUAD,
    attributes: [attr(1, 0, 'float32x3'), attr(2, 12, 'float32x3'), attr(3, 24, 'float32x4')],
  },
}

/** 编译 WGSL；有 error 级别的编译信息时抛 E302。 */
export async function compileShader(
  device: GPUDevice,
  code: string,
  label: string
): Promise<GPUShaderModule> {
  // 用错误作用域接住编译失败产生的校验错误，避免它变成 uncaptured error 打到 stderr
  device.pushErrorScope('validation')
  const module = device.createShaderModule({ code, label })
  const info = await module.getCompilationInfo()
  await device.popErrorScope()
  const errors = info.messages.filter((m) => m.type === 'error')
  if (errors.length > 0) {
    const detail = errors.map((m) => `${m.lineNum}:${m.linePos} ${m.message}`).join('；')
    throw new InkgpuError('E302', `${label} 的 WGSL 编译失败：${detail}`, '按报错的行号修正 WGSL')
  }
  return module
}

export interface PrimitivePipeline {
  pipeline: GPURenderPipeline
  quad: GPUBuffer
}

export interface PipelineCache {
  uniformLayout: GPUBindGroupLayout
  /** 两个三角形 [0,1,2, 0,2,3]，所有图元共用 */
  indexBuffer: GPUBuffer
  /** 按图元类型懒编译（首次约数百毫秒），同一 device 上只编译一次 */
  primitive(kind: PrimitiveKind): Promise<PrimitivePipeline>
}

function createBuffer(
  device: GPUDevice,
  data: Float32Array | Uint16Array,
  usage: number
): GPUBuffer {
  const buffer = device.createBuffer({
    size: data.byteLength,
    usage: usage | GPUBufferUsage.COPY_DST,
  })
  device.queue.writeBuffer(buffer, 0, data)
  return buffer
}

async function buildPrimitive(
  device: GPUDevice,
  layout: GPUBindGroupLayout,
  kind: PrimitiveKind
): Promise<PrimitivePipeline> {
  const spec = SPECS[kind]
  const [vertexModule, fragmentModule] = await Promise.all([
    compileShader(device, spec.vertex, `${kind} vertex`),
    compileShader(device, spec.fragment, `${kind} fragment`),
  ])
  const pipeline = await device.createRenderPipelineAsync({
    label: `inkgpu ${kind}`,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: {
      module: vertexModule,
      entryPoint: 'main',
      buffers: [
        { arrayStride: 8, stepMode: 'vertex', attributes: [attr(0, 0, 'float32x2')] },
        { arrayStride: STRIDE[kind] * 4, stepMode: 'instance', attributes: spec.attributes },
      ],
    },
    fragment: {
      module: fragmentModule,
      entryPoint: 'main',
      targets: [{ format: TARGET_FORMAT, blend: NORMAL_BLEND }],
    },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    multisample: { count: SAMPLE_COUNT },
  })
  return {
    pipeline,
    quad: createBuffer(device, new Float32Array(spec.quad), GPUBufferUsage.VERTEX),
  }
}

const caches = new WeakMap<GPUDevice, PipelineCache>()

export function getPipelineCache(device: GPUDevice): PipelineCache {
  const cached = caches.get(device)
  if (cached) return cached
  const uniformLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }],
  })
  const indexBuffer = createBuffer(
    device,
    new Uint16Array([0, 1, 2, 0, 2, 3]),
    GPUBufferUsage.INDEX
  )
  const pending = new Map<PrimitiveKind, Promise<PrimitivePipeline>>()
  const cache: PipelineCache = {
    uniformLayout,
    indexBuffer,
    primitive(kind) {
      let entry = pending.get(kind)
      if (!entry) {
        entry = buildPrimitive(device, uniformLayout, kind)
        pending.set(kind, entry)
      }
      return entry
    },
  }
  caches.set(device, cache)
  return cache
}

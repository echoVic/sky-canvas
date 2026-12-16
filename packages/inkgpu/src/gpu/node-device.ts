import { create, globals } from 'webgpu'
import { InkgpuError } from '../errors.js'

export interface NodeGpu {
  gpu: GPU
  adapter: GPUAdapter
  device: GPUDevice
}

const NO_ADAPTER_HINT =
  'macOS 需要 Metal；Linux 需要 Vulkan 驱动或 Mesa 25 的 lavapipe（Debian 12 自带的 22.3 不行，' +
  '可从 bookworm-backports 安装 mesa-vulkan-drivers libvulkan1），' +
  '并把 VK_ICD_FILENAMES 设为 /usr/share/vulkan/icd.d/lvp_icd*.json 中的实际文件，同时设置 XDG_RUNTIME_DIR'

/** 用 Dawn（npm 包 webgpu）创建 device。dawnOptions 原样传给 create()，如 ['backend=vulkan']。 */
export async function createNodeGpu(dawnOptions: string[] = []): Promise<NodeGpu> {
  // GPUBufferUsage / GPUTextureUsage / GPUMapMode 等常量由 webgpu 包提供
  Object.assign(globalThis, globals)
  let adapter: GPUAdapter | null
  // 引用 gpu 对象，防止它在 device 使用期间被回收
  const gpu = create(dawnOptions)
  try {
    adapter = await gpu.requestAdapter()
  } catch (error) {
    throw new InkgpuError('E301', `获取 WebGPU adapter 失败：${String(error)}`, NO_ADAPTER_HINT)
  }
  if (!adapter) throw new InkgpuError('E301', '没有可用的 WebGPU adapter', NO_ADAPTER_HINT)
  const device = await adapter.requestDevice()
  return { gpu, adapter, device }
}

let shared: Promise<NodeGpu> | undefined

/** 进程内共享的 device；管线缓存挂在 device 上，随之复用。失败后下次调用会重试。 */
export function getNodeGpu(): Promise<NodeGpu> {
  shared ??= createNodeGpu().catch((error: unknown) => {
    shared = undefined
    throw error
  })
  return shared
}

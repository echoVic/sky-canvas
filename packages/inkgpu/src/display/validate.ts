import { InkgpuError } from '../errors.js'
import { type Batch, type DisplayList, STRIDE } from './types.js'

function fail(message: string, hint: string): never {
  throw new InkgpuError('E101', message, hint)
}

function validateBatch(batch: Batch, index: number): void {
  const where = `batches[${index}]（${batch.kind}）`
  const stride = STRIDE[batch.kind]
  if (stride === undefined)
    fail(`${where} 的图元类型未知`, '可用类型：rect、circle、segment、trapezoid')
  if (batch.instances.length % stride !== 0) {
    fail(
      `${where} 的 instances 长度 ${batch.instances.length} 不是 ${stride} 的整数倍`,
      '用 createWriter/pushXxx 构建批次'
    )
  }
  const { layerOpacity, clip } = batch
  if (layerOpacity !== undefined && !(layerOpacity >= 0 && layerOpacity <= 1)) {
    fail(
      `${where} 的 layerOpacity=${layerOpacity} 超出 0~1`,
      'layerOpacity 取 0~1，省略表示直接绘制'
    )
  }
  if (clip && ![clip.x, clip.y, clip.width, clip.height].every(Number.isFinite)) {
    fail(`${where} 的 clip 含非有限数`, 'clip 的 x、y、width、height 都必须是有限数')
  }
}

/** 渲染前的结构校验；违反时抛 E101。 */
export function validateDisplayList(list: DisplayList): void {
  const { width, height, background } = list
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    fail(
      `画布尺寸必须是正整数，当前 ${width}×${height}`,
      '把 width、height 取整，例如 Math.round(w)'
    )
  }
  if (background[3] !== 1) {
    fail(
      `背景必须不透明，当前 alpha=${background[3]}`,
      'M0 不支持透明背景，请给不透明的背景色，例如 white'
    )
  }
  list.batches.forEach(validateBatch)
}

/** M0 用到的错误码；完整目录见设计方案 §7.3，M3 补全。 */
export type ErrorCode = 'E101' | 'E301' | 'E302'

/** inkgpu 对外抛出的错误：带错误码和可直接照做的修复提示。 */
export class InkgpuError extends Error {
  readonly code: ErrorCode
  readonly hint: string

  constructor(code: ErrorCode, message: string, hint: string) {
    super(`${code} ${message}`)
    this.name = 'InkgpuError'
    this.code = code
    this.hint = hint
  }
}

import { color as d3color } from 'd3-color'
import type { RGBA } from './types.js'

/**
 * 解析 CSS 颜色（与浏览器规则一致，基于 d3-color），opacity 与颜色自带的 alpha 相乘。
 * 不是合法颜色时返回 null，由调用方决定把它当列名还是报错（Plot 的 channel 语义）。
 */
export function parseColor(input: string, opacity = 1): RGBA | null {
  const parsed = d3color(input)
  if (!parsed) return null
  const { r, g, b, opacity: alpha } = parsed.rgb().clamp()
  // 'transparent' 的 r/g/b 是 NaN
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return [0, 0, 0, 0]
  return [r / 255, g / 255, b / 255, alpha * opacity]
}

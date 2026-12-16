import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import pixelmatch from 'pixelmatch'
import type { RenderedFrame } from '../../src/gpu/frame-renderer.js'
import { decodePNG, encodePNG } from '../../src/output/png.js'

/** 基准图目录，按 process.platform 分子目录 */
export const GOLDEN_DIR = dirname(fileURLToPath(import.meta.url))
/** pixelmatch 单像素色差阈值（0~1）；默认忽略抗锯齿像素 */
const THRESHOLD = 0.1
/** 允许不一致的像素比例，吸收同平台不同 GPU 的细微差异 */
export const MAX_DIFF_RATIO = 0.002

/** 不一致像素占比。两帧尺寸不同时返回 1。 */
export function diffRatio(
  actual: RenderedFrame,
  expected: RenderedFrame,
  diff?: Uint8Array
): number {
  if (actual.width !== expected.width || actual.height !== expected.height) return 1
  const { width, height } = actual
  const mismatched = pixelmatch(actual.pixels, expected.pixels, diff, width, height, {
    threshold: THRESHOLD,
  })
  return mismatched / (width * height)
}

/**
 * 与本平台基准图比对，返回不一致像素占比。
 * INKGPU_UPDATE_GOLDEN=1 时改为写入基准图并返回 0；超出容差时把实际图和差异图写到 __diff__/。
 */
export async function compareGolden(name: string, frame: RenderedFrame): Promise<number> {
  const baseline = join(GOLDEN_DIR, process.platform, `${name}.png`)
  if (process.env.INKGPU_UPDATE_GOLDEN === '1') {
    mkdirSync(dirname(baseline), { recursive: true })
    writeFileSync(baseline, await encodePNG(frame))
    return 0
  }
  if (!existsSync(baseline)) {
    throw new Error(
      `缺少基准图 ${baseline}：目视确认渲染正确后运行 pnpm --filter inkgpu test:golden:update`
    )
  }
  const diff = new Uint8Array(frame.pixels.length)
  const ratio = diffRatio(frame, await decodePNG(readFileSync(baseline)), diff)
  if (ratio > MAX_DIFF_RATIO) {
    const out = join(GOLDEN_DIR, '__diff__', process.platform)
    mkdirSync(out, { recursive: true })
    writeFileSync(join(out, `${name}.actual.png`), await encodePNG(frame))
    if (ratio < 1)
      writeFileSync(join(out, `${name}.diff.png`), await encodePNG({ ...frame, pixels: diff }))
  }
  return ratio
}

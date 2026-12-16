// M0 性能基准：100 万点散点 + 100 万段折线，1200×600 @2x，从显示列表就绪到 PNG 字节（设计方案 §12）。
// 运行：pnpm --filter inkgpu bench
import { createWriter, finishBatch, pushCircle, pushSegment } from '../src/display/builders.js'
import { type DisplayList, STRIDE } from '../src/display/types.js'
import { renderFrame } from '../src/gpu/frame-renderer.js'
import { getNodeGpu } from '../src/gpu/node-device.js'
import { encodePNG } from '../src/output/png.js'

const N = 1_000_000
const W = 1200
const H = 600

function mulberry32(seed: number): () => number {
  let s = seed
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function scene(): DisplayList {
  const random = mulberry32(42)
  const dots = createWriter('circle', N)
  const line = createWriter('segment', N)
  let prevX = 0
  let prevY = H / 2
  for (let i = 0; i < N; i++) {
    const x = (i / N) * W
    const y = H / 2 + Math.sin((x / W) * 12) * H * 0.3 + (random() - 0.5) * H * 0.2
    pushCircle(dots, x, y, 1.5, [0.27, 0.51, 0.71, 0.4])
    if (i > 0) pushSegment(line, prevX, prevY, x, y, 1, [0.1, 0.1, 0.1, 1])
    prevX = x
    prevY = y
  }
  return {
    width: W,
    height: H,
    background: [1, 1, 1, 1],
    batches: [finishBatch(dots), finishBatch(line, { layerOpacity: 0.8 })],
  }
}

const t = () => performance.now()
let t0 = t()
const { device, adapter } = await getNodeGpu()
console.log(
  `device ${(t() - t0).toFixed(0)}ms (${adapter.info.vendor} ${adapter.info.architecture})`
)
const list = scene()
t0 = t()
// 预热帧：每个批次只留 1 个实例（kind、layerOpacity、scale 与正式帧相同），让管线在这里编译
await renderFrame(
  device,
  {
    ...list,
    batches: list.batches.map((b) => ({
      ...b,
      instances: b.instances.subarray(0, STRIDE[b.kind]),
    })),
  },
  { scale: 2 }
)
console.log(`warmup（每批 1 个实例，编译管线）${(t() - t0).toFixed(0)}ms`)
for (let run = 0; run < 3; run++) {
  t0 = t()
  const frame = await renderFrame(device, list, { scale: 2 })
  const t1 = t()
  const png = await encodePNG(frame)
  console.log(
    `render ${(t1 - t0).toFixed(0)}ms + png ${(t() - t1).toFixed(0)}ms = ${(t() - t0).toFixed(0)}ms（${(png.length / 1024).toFixed(0)} KB）`
  )
}
device.destroy()

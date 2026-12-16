# inkgpu 设计方案（v0.1）

> 面向编码 agent 的 WebGPU 图表框架：agent 写 Plot 风格的代码，inkgpu 用同一套 WebGPU 管线在终端出图、在浏览器预览，并给 agent 一套「看不见图也能读懂并自行修正」的工具链。
>
> 状态：设计已逐节确认（2026-12-16 brainstorming），待 spec 评审后进入实施计划。

## 1. 背景与定位

### 1.1 为什么要做

sky-canvas 已有的 agent 能力（v0.3 场景 SDK、v0.4 snapshot-ops 闭环、headless CLI）属于**封闭词汇表**：元素类型和字段 schema 是固定的，agent 只能组合预定义的元素。飞书画板、Excalidraw MCP、tldraw 也都是这条路。inkgpu 走**开放词汇表**：agent 写代码，能画出什么由代码决定，不受 schema 限制。

### 1.2 竞品格局（2026-12 调研，ego 浏览器 + GitHub 核实）

| 层次 | 已有玩家 | 面向 agent |
|---|---|---|
| 底层 WebGPU | **vercel-labs/vgpu**（0.6.0，Dawn headless，agent 工具链完整） | ✅ |
| GPU 2D 渲染 | Vello、Tencent/tgfx、PixiJS | ❌ |
| GPU 图表 | ChartGPU（百万点 60fps） | ❌ |
| 代码即源（DOM） | Remotion、HyperFrames | ✅ |
| 封闭词汇画布 | Excalidraw MCP、tldraw、飞书、Spline Hana | ✅ |
| **GPU 上的 2D 语义层，面向 agent，代码即源** | **空缺** | — |

**定位**：inkgpu 填的是 vgpu **上面那一层**（矢量图元、文字、比例尺、图表），不和 vgpu 争底层，也不和 HTML 路线争排版。v0.1 锚定**大数据量图表**：这个场景里 WebGPU 明显胜过 HTML/SVG，vgpu 也没有覆盖。

### 1.3 决策记录

| 问题 | 结论 |
|---|---|
| agent 操作的对象 | 2D 场景和图形 |
| 首要接入方式 | 编码 agent 直接使用（CLI + skill，headless） |
| WebGPU 的角色 | 表现力、规模、保真一致（只维护一套管线）；参考 Remotion 的 skill 形态 |
| 创作介质 | 代码即源（不再用 JSON ops 编辑文档） |
| 产出 | 静态图；API 中预留 `frame` 参数，给以后的时间轴用 |
| 旧代码 | 新建包，按需挑拣复用；旧包冻结 |
| v0.1 锚点 | 大数据量图表；生成艺术通过 L0 逃生舱对接 WGSL |
| 作者 API | 函数式图形语法，**兼容 Observable Plot 子集** |
| headless 后端 | Dawn（npm `webgpu`），不用 Chromium（spike 已验证，见 §11） |
| 中文字体 | 首次使用时下载并缓存 |
| 名字 | 包名、CLI、skill 统一叫 `inkgpu` |

## 2. 目标与非目标

**v0.1 目标**
- agent 写 `*.chart.ts`（Plot 兼容子集），`npx inkgpu render` 用 Dawn 输出 PNG，不依赖浏览器。
- 提供 `check` / `inspect` / `render` / `docs` / `doctor` 命令，加上基础版 `studio` 预览。
- 每条诊断都带修复提示，agent 能据此自我修正。
- 随包发布 skill，采用路由型 `SKILL.md` + 各主题 `REFERENCE.md`。

**非目标（v0.1 不做）**
- 动画和视频导出（`frame` 已预留，v0.1 固定为 0）。
- 交互：`tip`、`pointer`、缩放。
- 计算类 mark：`density` / `hexbin` / `raster` / `contour`。这是 v0.2 的首选方向。
- facet 分面、地图投影、`linear`/`step` 以外的曲线插值。
- 结构图和设计稿组件、MCP server。
- **嵌入第三方网页的浏览器端求值**（`chart.mount()`），见 §6.5。

## 3. 架构

```
agent 写的 chart.ts ──► inkgpu CLI：render / check / inspect / studio / docs / doctor
                                  │ （只在 Node 中求值）
  L3  plot({ marks })：Plot 兼容的 mark、transform、channel
  L2  比例尺(d3-scale)、刻度、格式化、文字测量、边距自适应、图例布局
  L1  显示列表：按 mark 顺序排列的实例批次（纯 TypedArray，可序列化）
  L0  GPU：Node 用 Dawn，浏览器用 navigator.gpu；同一套 WGSL；自定义 WGSL 批次
                                  │
            PNG + 诊断 + inspect 快照            studio：浏览器只跑 L0
```

**核心原则**：一张图是 `(spec, data, frame) → 显示列表` 的纯函数。每一层都可以下钻：mark 是返回 L1 图元的函数，L1 不够用时可以写带 WGSL 的自定义批次。

### 3.1 包结构

新建 `packages/inkgpu/`，单一公开入口 + 子路径导出：`inkgpu/plot`、`inkgpu/data`，bin 为 `inkgpu`。遵守仓库约束：单文件不超过 200 行，单目录不超过 8 个文件。

```
packages/inkgpu/src/
  gpu/          L0：device（node/browser）、pipelines、batch-renderer、readback
  display/      L1：批次类型、builder、二进制序列化
  text/         字体加载与缓存、字形覆盖率图集、文字测量
  scales/       L2：比例尺封装、刻度、格式化、边距与图例布局
  plot/         L3：plot()、channel 解析
  plot/marks/   basic/（dot line area bar rect）、guides/（rule tick text axis grid frame）
  plot/transforms/  bin、group、stack
  data/         csv、json、random(seed)
  diagnostics/  错误码目录、各项检查、输出格式化
  cli/          入口、各子命令、模块加载（esbuild）
  studio/       Vite 服务 + 浏览器 L0 客户端
packages/inkgpu/docs/   随包文档（inkgpu docs 读取）
skills/inkgpu/          skill（见 §7.4）
```

### 3.2 复用与冻结

- **从 `@sky-canvas/renderer` 移植**：
  - 实例化矩形、圆、线段的 WGSL 和管线布局（spike 已验证，原样编译通过）；
  - `computeSDF` 等纯函数，留给以后的缩放交互；
  - snapshot 的思路，演化为 `inspect`。
- **复用的外部依赖**：
  - d3-scale、d3-array、d3-time-format、d3-format、d3-dsv、d3-scale-chromatic，与 Plot 相同的依赖，保证行为一致；
  - `webgpu`（Dawn）；
  - `@napi-rs/canvas`（字形栅格化 + PNG 编码）；
  - esbuild（加载用户模块）；
  - Vite（studio）。
- **冻结**：`@sky-canvas/renderer`、`@sky-canvas/sdk`、`src/` 应用、旧 CLI。`skills/sky-draw` 标为废弃并指向 `skills/inkgpu`。inkgpu 稳定后再决定旧包是归档还是删除。

## 4. 作者模型

### 4.1 入口约定

```ts
// latency.chart.ts
import * as Plot from 'inkgpu/plot'
import { csv } from 'inkgpu/data'

const rows = await csv('./latency.csv', { typed: true })   // 路径相对于本文件
export default Plot.plot({
  width: 1200, height: 600,
  y: { type: 'log', label: '延迟 (ms)', grid: true },
  color: { legend: true },
  marks: [
    Plot.dot(rows, { x: 'ts', y: 'p99', fill: 'region', r: 1.5, fillOpacity: 0.4 }),
    Plot.lineY(rows, { x: 'ts', y: 'p50', stroke: 'white' }),
  ],
})
```

`export default` 可以是一个 `Chart`，也可以是 `(ctx: { frame: number; props?: unknown }) => Chart | Promise<Chart>`。允许 top-level await。

### 4.2 兼容范围（以 Plot 0.6.19 的语义为准）

- **plot 选项**：`width`、`height`、`margin` / `marginTop|Right|Bottom|Left`、`marks`、`style`（只支持对象形态的 `background`、`color`、`fontFamily`、`fontSize`；`color` 是坐标轴和文字默认取的 currentColor；字符串形态的 style 报 E101）；比例尺 `x`、`y`、`color`、`r`、`opacity` 的 `type`、`domain`、`range`、`nice`、`zero`、`label`、`ticks`、`tickFormat`、`tickRotate`、`scheme`、`legend`、`grid`。
- **marks**：`dot`、`line` / `lineX` / `lineY`、`areaX` / `areaY`、`barX` / `barY`、`rect` / `rectX` / `rectY`、`ruleX` / `ruleY`、`tickX` / `tickY`、`text`、`axisX` / `axisY`、`gridX` / `gridY`、`frame`。
- **transforms**：`binX` / `binY`、`groupX` / `groupY`、`stackY`（`barY` / `areaY` 中隐式使用）。
- **channel 语义与 Plot 完全一致**：
  - 取值可以是字段名、逐行调用的 accessor、数组、数字常量，或 `{transform}` / `{value, scale}` 对象；
  - `fill` / `stroke` 给合法 CSS 颜色时当常量，否则当列名。
- **为大数据扩展**：channel 可以直接传 TypedArray 平行列，跳过逐行的 accessor。
- **比例尺类型**：`linear`、`log`、`sqrt`、`pow`、`symlog`、`time`、`utc`、`band`、`point`、`ordinal`、`categorical`。

### 4.3 有意与 Plot 不同的地方

1. `plot()` 返回 `Chart`，不是 SVG。保留 `chart.scale(name)`，与 Plot 兼容。
2. 函数 mark 返回 **L1 图元**，不是 SVG 元素；这是下钻入口。
3. 文字样式只支持 `fontSize`、`fontWeight`、`fill`、`textAnchor`、`lineAnchor`、`rotate`，不支持任意 CSS。
4. **不支持的选项必须报错**（见 §8），不能静默忽略。兼容矩阵随包发布在 `inkgpu docs cat compat`。

### 4.4 数据与确定性

- `inkgpu/data`：`csv(path, { typed })`（基于 d3-dsv + autoType）、`json(path)`、`random(seed)`（mulberry32）。
- 必须保证确定性：同样的输入产出同样的显示列表。`check` 会检测非确定性（W401）。

## 5. 渲染管线

```
spec ─► ① 求值：channel / transform / 比例尺 ─► ② 布局：刻度、边距自适应、图例
     ─► ③ 显示列表（L1） ─► ④ 字形：收集 → 栅格化 → 打包图集
     ─► ⑤ GPU：4x MSAA，逐批次 instanced draw ─► resolve ─► PNG / 浏览器画布
```

### 5.1 显示列表

批次格式：`{ kind, instances: Float32Array, clip?: Rect, layerOpacity?: number }`。kind 包括 `rect` / `circle` / `segment` / `trapezoid` / `glyph` / `custom`（custom 带用户 WGSL）。

- **draw call 数量与 mark 数成正比，与数据量无关**。z 序和 Plot 一致：先按 mark 顺序，再按数据顺序。
- 可以序列化成二进制，studio 通过它把 Node 的求值结果传给浏览器（§6.5）。

### 5.2 mark 到图元的映射

| mark | 图元 |
|---|---|
| bar / rect / cell / frame 填充 | `rect` 实例（复用现有 shader） |
| dot | `circle` 实例，shader 内 SDF 抗锯齿（复用） |
| line / rule / tick / 坐标轴线 / 网格 | `segment` 实例（复用）；半透明折线先不透明地画到图层，再整体乘 `layerOpacity` 合成，与 SVG 语义一致 |
| area | 逐段 `trapezoid` 实例（新增 shader），只处理 x 单调的面积 |
| text / 刻度标签 / 图例 | `glyph` 实例 |
| clip | 用 scissor rect 实现 |

抗锯齿：所有边缘统一走 4x MSAA；圆和文字再叠加 shader 内的 AA。

### 5.3 文字

- 静态出图时目标字号是确定的，所以按**字体 × 字号 × 缩放倍率**生成**覆盖率位图图集**。小字号下比 SDF 清晰，SDF 留给以后的缩放交互。
- 字形只在 Node 中用 `@napi-rs/canvas` 栅格化，按需收集实际用到的字（中文字符不预先生成）。浏览器不做栅格化，直接接收图集位图（§6.5），从根本上保证两端一致。
- **字体**：
  - 拉丁字体内置 Inter（OFL）。
  - 中文字体在首次遇到中文时下载 Noto Sans SC（OFL），**锁定版本并校验 sha256**，缓存到 `$XDG_CACHE_HOME/inkgpu/fonts`（默认 `~/.cache/inkgpu/fonts`）。可以用 `INKGPU_CACHE_DIR` 或 `--font <file>` 覆盖。
  - **永远不悄悄退回系统字体**。
- **v0.1 不支持**复杂文字整形和 kerning，只支持拉丁文和中日韩文字从左到右排版。

### 5.4 颜色与输出

- 渲染目标格式用 `rgba8unorm`（不用 `-srgb`），让混合观感与浏览器里的 SVG/Canvas 一致。
- 支持 `--scale <n>` 高清输出。PNG 编码复用 `@napi-rs/canvas`。
- 自定义 WGSL 批次（L0）：通过 `Plot.custom({ wgsl, instances, layout })` 接入，管线由 inkgpu 管理。

## 6. 运行环境

### 6.1 Node（主路径）
通过 Dawn 获取 device，渲染到离屏纹理，经 `copyTextureToBuffer` 读回。管线按 kind 缓存，进程内复用。

### 6.2 环境要求
- Node 22+，和仓库一致。
- macOS 走 Metal；Linux 需要 Vulkan 驱动或 lavapipe，lavapipe 要求 Mesa 足够新（Mesa 25.0 可用，来自 Debian trixie 或 bookworm-backports；bookworm 自带的 22.3 不可用）。`inkgpu doctor` 负责检测并给出安装提示。
- `webgpu` 包锁定精确版本，升级时必须跑黄金图回归。

### 6.3 管线缓存
首次编译 shader 约 450ms（spike 实测）。同一进程内缓存管线；`studio` 是常驻进程，天然受益。

### 6.4 GPU 错误
- 用 `pushErrorScope` 包住管线创建和每个批次，错误归属到具体 mark。
- device lost 时重建一次，再失败就报 E303。

### 6.5 studio：只在 Node 中求值
`inkgpu studio` 是一个 Vite 服务：
- **Node 端**：监听 `*.chart.ts` 的变化，变化后重新求值，并把显示列表、字形图集、诊断和 inspect 结果通过 WebSocket 推给浏览器。
- **浏览器端**：只跑 L0，用 `navigator.gpu` 和同一套 WGSL 绘制。

这样求值路径只有一条，两端显示列表一致，浏览器也不需要文件系统或字体加载。代价是 100 万实例约 32MB 走本地 WebSocket，对本机预览可以接受。v0.1 不做在 studio 里编辑并回写源码。

> 设计变更说明：brainstorming 第 2、3 节原本计划提供浏览器端的 `chart.mount(canvas)`，并在浏览器里用 FontFace 栅格化文字。写 spec 时改为「只在 Node 中求值、浏览器只跑 L0」，浏览器端求值推迟到 v0.2。理由是一致性更强、v0.1 范围更小，而首要接入方式本来就是终端。

## 7. agent 工具链

### 7.1 命令

| 命令 | 行为 |
|---|---|
| `inkgpu render <file> [-o out.png] [--scale n] [--props json] [--json]` | 出图，并打印摘要和诊断 |
| `inkgpu check <file> [--json] [--strict]` | 求值 + 布局 + 检查，不渲染，速度快（只有存在自定义 WGSL 时才获取 device 来编译校验） |
| `inkgpu inspect <file> [--json]` | 输出语义快照 |
| `inkgpu studio [dir]` | 本地预览，带热更新，旁边显示诊断和 inspect 面板 |
| `inkgpu docs find <q>` / `docs cat <page>` | 离线查询随包文档，包括兼容矩阵和错误码 |
| `inkgpu doctor` | 检查 Node、Dawn adapter、字体缓存、Linux 驱动 |

### 7.2 输出示例

```
✓ latency.chart.ts → out.png 1200×600 @2x (183ms)
  dot 1,000,000 (12 NaN dropped) · lineY 1,000,000 · x: time 9 ticks · y: log [1, 5000]
  ⚠ W101 axisX 刻度标签重叠 3 对 → 提示: x: { ticks: 6 } 或 x: { tickRotate: -45 }
```

`inspect` 的文本形态控制在几百 token 以内，包含以下内容：
- 画布尺寸、实际边距；
- 每个比例尺的类型、定义域、值域、刻度值；
- 每个 mark 的类型、数据行数、绘制实例数、丢弃数、包围盒；
- 所有文字项的内容、位置和包围盒；
- 图例的条目。

### 7.3 诊断规则目录

所有诊断统一为 `{ code, severity, path, message, hint, docs }`。

| 码段 | 内容 |
|---|---|
| E1xx 规格 | E101 不支持的选项、E102 未知 mark/transform、E110 列名不存在（附最相近的列名建议） |
| E2xx 数据 | E201 文件不存在、E202 解析失败 |
| E3xx GPU | E301 无 adapter（提示运行 doctor）、E302 WGSL 编译失败（定位到 mark）、E303 device lost |
| E4xx 字体 | E401 字体下载或校验失败 |
| E5xx 用户代码 | E501 模块抛出异常（通过 source map 映射回 chart 文件的行号） |
| W1xx 布局 | W101 刻度标签重叠、W102 文字溢出或被裁剪、W103 图例溢出 |
| W2xx 数据质量 | W201 丢弃比例超过 1%、W202 log 比例尺遇到非正值、W203 分类数超过配色方案可区分的数量 |
| W3xx 视觉 | W301 严重过度绘制：某个 mark 在被覆盖区域内平均每像素超过 20 个实例，且 opacity ≥ 0.5（建议降低透明度，或等 v0.2 的 density）；W302 文字与背景对比度低于 3:1（WCAG） |
| W4xx 确定性 | W401 两次求值得到的显示列表不一致 |

### 7.4 skill

```
skills/inkgpu/
  SKILL.md               核心循环、MUST 规则、什么情况读哪个 reference
  plot/REFERENCE.md      兼容子集、与 Plot 的差异、👍/👎 示例
  data/REFERENCE.md      大数据加载、TypedArray 列、性能注意事项
  tooling/REFERENCE.md   check/inspect/render/studio 的用法，如何读诊断
  custom-marks/REFERENCE.md  下钻：函数 mark、L1 图元、自定义 WGSL
  learnings/             图表经验沉淀
```

- **核心循环**：写或改 `*.chart.ts` → `inkgpu check` → `inkgpu render` → 看图和摘要 → 迭代。用户要求预览时启动 `studio`。
- **MUST 规则**：
  - 保留用户在对话之外做的改动；
  - 不能忽略 E 类诊断；处理 W 类时要么修复，要么向用户说明原因；
  - channel 优先写字段名，以保留自动生成的坐标轴标签；
  - 随机数只用 `random(seed)`。
- **版本同步**：版本相关的 API 细节一律指向 `inkgpu docs`，避免 skill 与包版本脱节（vgpu 的做法）。

## 8. 错误处理原则

1. **显式优先**：不支持的选项、不存在的列、字体问题，一律报错，不做静默降级。
2. **有 E 不出图**：存在错误时拒绝输出残缺图片；W 只提示，不阻断。
3. **退出码**：0 成功，1 有错误；`--strict` 下有警告返回 2。
4. **每条诊断都要能直接修**：`hint` 给出具体的改法，`docs` 指向对应的错误码页面。

## 9. 测试策略

1. **纯函数单测（主力，不需要 GPU）**：spec → 比例尺 / 刻度 / 布局 → 显示列表，用 vitest，覆盖率不低于 85%。
2. **Plot 对照测试**：同一批 spec 同时交给 `@observablehq/plot@0.6.19`（在 jsdom 中运行，用 `plot.scale()` 读取结果）和 inkgpu，比较比例尺定义域、刻度值和格式化字符串，必须一致。
3. **显示列表快照**：保证确定性，同时防回归。
4. **GPU 黄金图**：用 Dawn 渲染，经 pixelmatch 带容差比对。没有 adapter 时标为 **skipped**，不能计为通过。CI 用 Linux + lavapipe。
5. **诊断测试**：每个错误码至少一个会触发它的用例，并断言 `hint` 存在。
6. **agent 评测集**（M4）：10 个任务，由编码 agent 带 skill 完成，记录成功率、render 轮数、诊断被采纳的次数。任务覆盖：
   - 百万点散点 + 图例、多条时间序列、`binX` 直方图；
   - 堆叠面积、分组柱状图、log 延迟图；
   - 带注释文字的图、暗色主题海报图；
   - 中文标签图、修复一张故意写错的图。

## 10. 里程碑

| 里程碑 | 内容 | 退出标准 |
|---|---|---|
| M0 底座 | 包骨架；L0 双端 device；移植 rect/circle/segment 管线，新增 trapezoid；显示列表；PNG 输出；黄金图测试 | macOS 和 Linux（lavapipe）上的黄金图都通过 |
| M1 文字 | 字形覆盖率图集、Inter 内置、Noto Sans SC 下载缓存、glyph 批次 | 中英文刻度标签渲染正确，E401 路径可以测试 |
| M2 Plot 核心 | channel 解析、比例尺、§4.2 中所有 mark 和 transform、图例、边距自适应 | Plot 对照测试全部通过 |
| M3 工具链 | render / check / inspect / docs / doctor 五个命令、诊断规则目录、inspect 格式、随包文档 | 每个错误码都有测试 |
| M4 发布 | studio、skill、agent 评测集、README 和仓库 CLAUDE.md 更新、发布 `inkgpu@0.1.0` | 达到 §12 的成功标准 |

## 11. spike 结论（2026-12-16，一次性代码，不进仓库）

| 项目 | 结果 |
|---|---|
| 环境 | Apple Metal-3，Node 22.23，`webgpu@0.4.0` |
| 现有 WGSL | 实例化矩形 shader 原样编译通过，无任何警告 |
| 冷启动 | 进程启动 + 拿到 adapter/device 共 0.37s；首次编译管线 451ms |
| 100 万 / 500 万实例 | 上传 + 绘制 + 读回：26ms / 154ms（1600×1000，无 MSAA） |
| 确定性 | 同一台机器上两次渲染逐字节一致 |
| 瓶颈 | 纯 JS 的 PNG 编码约 110ms、JS 生成数据约 64ms/百万，都不在 GPU |
| `webgpu` 版本 | 0.4.0 在持有 device 的进程自然退出时段错误（exit 139）；改为锁定 0.6.2，退出正常 |
| Linux lavapipe | bookworm 自带的 Mesa 22.3 被 Dawn 拒绝（缺 shaderUniform*ArrayDynamicIndexing）；bookworm-backports 的 Mesa 25.0.7（LLVM 15，x86_64）：通过 |
| M0 基准 | M0 实测（`pnpm --filter inkgpu bench`），与上面 spike 各行（`webgpu@0.4.0`）不是同一次测量。100 万圆 + 100 万线段（图层 0.8），1200×600@2x，跑 6 个进程、每个进程 1 个预热帧 + 3 个正式帧，测量时机器负载较高（load average 约 25），数字有波动：预热帧每批 1 个实例，管线在这里编译，57–266ms；第 1 个正式帧不含管线编译，渲染（校验 + 上传 + 绘制 + 读回）146–203ms + PNG 82–108ms（合计 227–306ms，中位 265ms）；第 2、3 帧渲染 78–255ms + PNG 77–99ms（合计 155–354ms，中位 187ms）。环境：Apple M2 Pro（Mac14,10），Metal-3，macOS 27.2.1，Node 22.23.1，`webgpu@0.6.2` |

## 12. 成功标准（建议值，待评审确认）

- M 系列 Mac 上，100 万点散点 + 折线从数据加载完成到 PNG 写出（1200×600@2x）**< 300ms**。
- `inkgpu render` 冷启动加一张简单图的总耗时 **< 1.5s**。
- agent 评测集中 **≥ 8/10** 的任务能在 **≤ 3 轮** render 内完成并通过人工验收。
- Plot 对照测试 **100%** 一致。

## 13. 风险与尚未验证的问题

| 风险 | 应对 |
|---|---|
| Linux + lavapipe 上的 Dawn 未验证 | 放在 M0 第一件事，不可行时改用 Docker + Mesa 镜像 |
| `@napi-rs/canvas` 栅格化字形的质量未验证 | M1 开头做目视评审，与 Chrome 的同字号文字对比 |
| 不同 GPU 之间不保证逐像素一致 | 黄金图对比使用容差；基准图按平台分别保存 |
| `webgpu@0.4.0` 和 vgpu 都还没到 1.0 | 锁定精确版本；inkgpu 不依赖 vgpu |
| 100 万行 CSV 的解析耗时可能超过渲染 | §12 的性能指标不含解析；`data/REFERENCE.md` 引导 agent 使用 typed 列；必要时在 v0.2 加 Arrow |
| Plot 升级导致语义漂移 | 兼容基线锁定在 0.6.19，升级基线是单独的任务 |
| 中文字体首次下载需要联网 | `doctor` 提前检测；支持 `--font` 指定本地文件；E401 给出离线提示 |

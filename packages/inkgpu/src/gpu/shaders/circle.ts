import { UNIFORMS_WGSL } from './common.js'

/**
 * 改自原 INSTANCED_CIRCLE_VERTEX_SHADER：单位 quad (-1,-1)~(1,1) 向外多扩 1 个物理像素，
 * 让过渡带外半边也落在 quad 内（MSAA 不会把它裁掉）。抗锯齿参数在这里按物理像素算好，flat 传给片段：
 * - 片段 alpha 是以 edge 为中心、宽 1px 的线性过渡，二维积分得到的墨量是 π(edge² + 1/12)；
 *   取 edge = sqrt(r² − 1/12)（r 为物理像素半径，与 r 相差不到 1/(24r) 像素），墨量恰为 πr²。
 * - r < 1/√3 时 edge 固定 0.5，alpha 再乘 ink = 3r²，亚像素点的墨量同样是 πr²；两段在 1/√3 处连续。
 */
export const CIRCLE_VERTEX = /* wgsl */ `
${UNIFORMS_WGSL}
struct VertexInput {
  @location(0) position: vec2<f32>,
  @location(1) i_center: vec2<f32>,
  @location(2) i_radius: f32,
  @location(3) i_color: vec4<f32>,
}

struct VertexOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) localPos: vec2<f32>,
  @location(1) color: vec4<f32>,
  @location(2) @interpolate(flat) edge: f32,
  @location(3) @interpolate(flat) ink: f32,
}

@vertex
fn main(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;

  let radius = input.i_radius / uniforms.pixelSize;
  let edge = sqrt(max(radius * radius - 1.0 / 12.0, 0.25));
  // 过渡带外沿在 edge + 0.5，quad 再多留半个像素
  let half = edge + 1.0;

  let worldPos = input.i_center + input.position * (half * uniforms.pixelSize);
  let modelPos = uniforms.modelMatrix * vec3<f32>(worldPos, 1.0);
  let projPos = uniforms.projectionMatrix * modelPos;

  output.position = vec4<f32>(projPos.xy, 0.0, 1.0);
  output.localPos = input.position * half;
  output.color = input.i_color;
  output.edge = edge;
  output.ink = min(1.0, 3.0 * radius * radius);

  return output;
}
`

/** 改自原 INSTANCED_CIRCLE_FRAGMENT_SHADER：按到圆边的物理像素距离做线性抗锯齿，过渡带以边为中心。 */
export const CIRCLE_FRAGMENT = /* wgsl */ `
struct FragmentInput {
  @location(0) localPos: vec2<f32>,
  @location(1) color: vec4<f32>,
  @location(2) @interpolate(flat) edge: f32,
  @location(3) @interpolate(flat) ink: f32,
}

@fragment
fn main(input: FragmentInput) -> @location(0) vec4<f32> {
  // localPos 以物理像素为单位，d 是到圆边的有符号距离（外正内负）
  let d = length(input.localPos) - input.edge;
  let alpha = clamp(0.5 - d, 0.0, 1.0) * input.ink;
  if (alpha < 0.001) {
    discard;
  }
  return vec4<f32>(input.color.rgb, input.color.a * alpha);
}
`

import { UNIFORMS_WGSL } from './common.js'

/** 原 INSTANCED_CIRCLE_VERTEX_SHADER：单位 quad (-1,-1)~(1,1) 缩放到半径，localPos 传给片段做 SDF 抗锯齿。 */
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
}

@vertex
fn main(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;

  let worldPos = input.i_center + input.position * input.i_radius;
  let modelPos = uniforms.modelMatrix * vec3<f32>(worldPos, 1.0);
  let projPos = uniforms.projectionMatrix * modelPos;

  output.position = vec4<f32>(projPos.xy, 0.0, 1.0);
  output.localPos = input.position;
  output.color = input.i_color;

  return output;
}
`

/** 原 INSTANCED_CIRCLE_FRAGMENT_SHADER：归一化距离 + fwidth 做边缘抗锯齿。 */
export const CIRCLE_FRAGMENT = /* wgsl */ `
struct FragmentInput {
  @location(0) localPos: vec2<f32>,
  @location(1) color: vec4<f32>,
}

@fragment
fn main(input: FragmentInput) -> @location(0) vec4<f32> {
  let dist = length(input.localPos);
  let aa = fwidth(dist);
  let alpha = 1.0 - smoothstep(1.0 - aa, 1.0, dist);
  if (alpha < 0.001) {
    discard;
  }
  return vec4<f32>(input.color.rgb, input.color.a * alpha);
}
`

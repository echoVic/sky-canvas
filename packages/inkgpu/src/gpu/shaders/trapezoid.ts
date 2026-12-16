import { UNIFORMS_WGSL } from './common.js'

/**
 * 新增：竖边梯形（面积图的一段）。单位 quad (0,0)~(1,1)：
 * x = mix(x0, x1, px)；上沿与下沿分别在两条竖边之间线性插值，再按 py 取上或下。
 * 要求同一实例两端的 top/bottom 不交叉（交叉的段由 M2 的 area mark 在交点处拆开）。
 */
export const TRAPEZOID_VERTEX = /* wgsl */ `
${UNIFORMS_WGSL}
struct VertexInput {
  @location(0) position: vec2<f32>,
  @location(1) i_left: vec3<f32>,
  @location(2) i_right: vec3<f32>,
  @location(3) i_color: vec4<f32>,
}

struct VertexOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) color: vec4<f32>,
}

@vertex
fn main(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;

  let px = input.position.x;
  let top = mix(input.i_left.y, input.i_right.y, px);
  let bottom = mix(input.i_left.z, input.i_right.z, px);
  let worldPos = vec2<f32>(mix(input.i_left.x, input.i_right.x, px), mix(top, bottom, input.position.y));
  let modelPos = uniforms.modelMatrix * vec3<f32>(worldPos, 1.0);
  let projPos = uniforms.projectionMatrix * modelPos;

  output.position = vec4<f32>(projPos.xy, 0.0, 1.0);
  output.color = input.i_color;

  return output;
}
`

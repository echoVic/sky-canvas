import { UNIFORMS_WGSL } from './common.js'

/** 原 INSTANCED_LINE_VERTEX_SHADER：单位 quad x 0~1（沿线）、y -0.5~0.5（垂直），平头端点。 */
export const SEGMENT_VERTEX = /* wgsl */ `
${UNIFORMS_WGSL}
struct VertexInput {
  @location(0) position: vec2<f32>,
  @location(1) i_p1: vec2<f32>,
  @location(2) i_p2: vec2<f32>,
  @location(3) i_width: f32,
  @location(4) i_color: vec4<f32>,
}

struct VertexOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) color: vec4<f32>,
}

@vertex
fn main(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;

  let dir = input.i_p2 - input.i_p1;
  let len = length(dir);
  let axis = select(vec2<f32>(1.0, 0.0), dir / len, len > 0.0001);
  let normal = vec2<f32>(-axis.y, axis.x);

  let worldPos = input.i_p1 + axis * (input.position.x * len) + normal * (input.position.y * input.i_width);
  let modelPos = uniforms.modelMatrix * vec3<f32>(worldPos, 1.0);
  let projPos = uniforms.projectionMatrix * modelPos;

  output.position = vec4<f32>(projPos.xy, 0.0, 1.0);
  output.color = input.i_color;

  return output;
}
`

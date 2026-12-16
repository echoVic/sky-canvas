import { UNIFORMS_WGSL } from './common.js'

/** 原 INSTANCED_RECT_VERTEX_SHADER：单位 quad (0,0)~(1,1)，世界坐标 = offset + position * size。 */
export const RECT_VERTEX = /* wgsl */ `
${UNIFORMS_WGSL}
struct VertexInput {
  @location(0) position: vec2<f32>,
  @location(1) i_offset: vec2<f32>,
  @location(2) i_size: vec2<f32>,
  @location(3) i_color: vec4<f32>,
}

struct VertexOutput {
  @builtin(position) position: vec4<f32>,
  @location(0) color: vec4<f32>,
}

@vertex
fn main(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;

  let worldPos = input.i_offset + input.position * input.i_size;
  let modelPos = uniforms.modelMatrix * vec3<f32>(worldPos, 1.0);
  let projPos = uniforms.projectionMatrix * modelPos;

  output.position = vec4<f32>(projPos.xy, 0.0, 1.0);
  output.color = input.i_color;

  return output;
}
`

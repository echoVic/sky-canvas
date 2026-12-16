/**
 * 新增：图层合成。全屏三角形逐像素读取图层（预乘 alpha）并乘以 opacity，
 * 配合 (one, one-minus-src-alpha) 混合叠到主画布上。
 */
export const COMPOSITE_WGSL = /* wgsl */ `
@group(0) @binding(0) var layer: texture_2d<f32>;
@group(0) @binding(1) var<uniform> opacity: vec4<f32>;

@vertex
fn vs_main(@builtin(vertex_index) index: u32) -> @builtin(position) vec4<f32> {
  var corners = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  return vec4<f32>(corners[index], 0.0, 1.0);
}

@fragment
fn fs_main(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
  return textureLoad(layer, vec2<i32>(position.xy), 0) * opacity.x;
}
`

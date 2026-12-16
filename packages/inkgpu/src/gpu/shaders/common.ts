// 从 packages/render-engine/src/adapters/webgpu/WebGPUShaders.ts 原样移植（2026-12-16）。
// 所有图元顶点着色器共用同一个 uniform：projection 把逻辑像素映射到 NDC，model 固定为单位矩阵。

/** 两个 mat3x3<f32>，每列按 16 字节对齐，共 96 字节。 */
export const UNIFORM_BYTES = 96

/** 逻辑坐标（原点左上，y 向下）到 NDC 的投影 + 单位 model 矩阵，按 WGSL 内存布局排列。 */
export function frameUniforms(width: number, height: number): Float32Array {
  // biome-ignore format: 按矩阵列排列
  return new Float32Array([
    2 / width, 0, 0, 0,   0, -2 / height, 0, 0,   -1, 1, 1, 0,
    1, 0, 0, 0,           0, 1, 0, 0,             0, 0, 1, 0,
  ])
}

export const UNIFORMS_WGSL = /* wgsl */ `
struct Uniforms {
  projectionMatrix: mat3x3<f32>,
  modelMatrix: mat3x3<f32>,
}

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
`

/** 原 BASIC_FRAGMENT_SHADER：直接输出插值颜色，边缘抗锯齿交给 4x MSAA。 */
export const BASIC_FRAGMENT = /* wgsl */ `
struct FragmentInput {
  @location(0) color: vec4<f32>,
}

@fragment
fn main(input: FragmentInput) -> @location(0) vec4<f32> {
  return input.color;
}
`

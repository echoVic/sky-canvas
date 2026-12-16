// inkgpu 主入口：与平台无关（不引入 webgpu、@napi-rs/canvas），浏览器也可以打包
export * from './display/builders.js'
export { parseColor } from './display/color.js'
export * from './display/types.js'
export { validateDisplayList } from './display/validate.js'
export { type ErrorCode, InkgpuError } from './errors.js'
export { createBrowserGpu } from './gpu/browser-device.js'
export { type RenderedFrame, type RenderOptions, renderFrame } from './gpu/frame-renderer.js'

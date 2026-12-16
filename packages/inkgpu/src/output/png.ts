import { createCanvas, ImageData } from '@napi-rs/canvas'
import type { RenderedFrame } from '../gpu/frame-renderer.js'

/** 把读回的帧编码为 PNG。帧是不透明的，putImageData 不会因预乘损失精度。 */
export async function encodePNG(frame: RenderedFrame): Promise<Buffer> {
  const canvas = createCanvas(frame.width, frame.height)
  const data = new Uint8ClampedArray(
    frame.pixels.buffer,
    frame.pixels.byteOffset,
    frame.pixels.byteLength
  )
  canvas.getContext('2d').putImageData(new ImageData(data, frame.width, frame.height), 0, 0)
  return canvas.encode('png')
}

/** 解码 PNG 为 RGBA 像素（黄金图比对用）。 */
export async function decodePNG(png: Buffer): Promise<RenderedFrame> {
  const { loadImage } = await import('@napi-rs/canvas')
  const image = await loadImage(png)
  const canvas = createCanvas(image.width, image.height)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0)
  const { data } = ctx.getImageData(0, 0, image.width, image.height)
  return {
    width: image.width,
    height: image.height,
    pixels: new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
  }
}

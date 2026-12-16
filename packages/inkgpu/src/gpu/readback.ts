/** copyTextureToBuffer 要求每行字节数按 256 对齐。 */
export function alignedBytesPerRow(width: number): number {
  return Math.ceil((width * 4) / 256) * 256
}

/** 把 rgba8unorm 纹理读回为紧凑的 RGBA 像素（去掉每行的对齐填充）。 */
export async function readTexturePixels(
  device: GPUDevice,
  texture: GPUTexture
): Promise<Uint8Array> {
  const { width, height } = texture
  const tight = width * 4
  const bytesPerRow = alignedBytesPerRow(width)
  const buffer = device.createBuffer({
    size: bytesPerRow * height,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  })
  const encoder = device.createCommandEncoder()
  encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow }, [width, height])
  device.queue.submit([encoder.finish()])
  await buffer.mapAsync(GPUMapMode.READ)
  const padded = new Uint8Array(buffer.getMappedRange())
  const pixels = new Uint8Array(tight * height)
  for (let y = 0; y < height; y++) {
    pixels.set(padded.subarray(y * bytesPerRow, y * bytesPerRow + tight), y * tight)
  }
  buffer.unmap()
  buffer.destroy()
  return pixels
}

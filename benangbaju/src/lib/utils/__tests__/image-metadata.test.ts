import { describe, it, expect } from 'vitest'
import sharp from 'sharp'
import { stripImageMetadata } from '../image-metadata'

describe('stripImageMetadata', () => {
  it('strips EXIF metadata (including GPS/camera tags) from JPEG images', async () => {
    const withExif = await sharp({
      create: { width: 16, height: 12, channels: 3, background: { r: 180, g: 120, b: 90 } },
    })
      .withExif({
        IFD0: {
          Make: 'TestPhone',
          Model: 'SecretCamera',
          Copyright: 'Private GPS User',
        },
      })
      .jpeg()
      .toBuffer()

    const beforeMeta = await sharp(withExif).metadata()
    expect(beforeMeta.exif).toBeDefined()

    const cleaned = await stripImageMetadata(withExif, 'image/jpeg')
    const afterMeta = await sharp(cleaned).metadata()

    expect(afterMeta.format).toBe('jpeg')
    expect(afterMeta.width).toBe(16)
    expect(afterMeta.height).toBe(12)
    expect(afterMeta.exif).toBeUndefined()
  })

  it('strips EXIF metadata from PNG and WebP images', async () => {
    const pngWithExif = await sharp({
      create: { width: 10, height: 10, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } },
    })
      .withExif({ IFD0: { Make: 'TestPhone' } })
      .png()
      .toBuffer()

    const cleanedPng = await stripImageMetadata(pngWithExif, 'image/png')
    const pngMeta = await sharp(cleanedPng).metadata()
    expect(pngMeta.format).toBe('png')
    expect(pngMeta.exif).toBeUndefined()

    const webpWithExif = await sharp({
      create: { width: 10, height: 10, channels: 3, background: { r: 0, g: 255, b: 0 } },
    })
      .withExif({ IFD0: { Make: 'TestPhone' } })
      .webp()
      .toBuffer()

    const cleanedWebp = await stripImageMetadata(webpWithExif, 'image/webp')
    const webpMeta = await sharp(cleanedWebp).metadata()
    expect(webpMeta.format).toBe('webp')
    expect(webpMeta.exif).toBeUndefined()
  })

  it('handles GIF images cleanly', async () => {
    const gifBuf = await sharp({
      create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 255, alpha: 1 } },
    })
      .gif()
      .toBuffer()

    const cleanedGif = await stripImageMetadata(gifBuf, 'image/gif')
    const gifMeta = await sharp(cleanedGif).metadata()
    expect(gifMeta.format).toBe('gif')
    expect(gifMeta.exif).toBeUndefined()
  })

  it('rejects malformed image buffers (fail-closed)', async () => {
    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01])
    await expect(stripImageMetadata(fakeJpeg, 'image/jpeg')).rejects.toThrow()
  })
})

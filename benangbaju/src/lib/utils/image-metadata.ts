import sharp from 'sharp'

const MAX_INPUT_PIXELS = 40_000_000 // ~40 MP guard against decompression bombs

/**
 * Strips EXIF (including GPS coordinates, camera info, timestamps), IPTC, and XMP metadata
 * from uploaded images while auto-applying EXIF orientation and keeping ICC color profiles
 * so product/review photos retain accurate colors and orientation.
 */
export async function stripImageMetadata(buffer: Buffer, mimeType: string): Promise<Buffer> {
  if (mimeType === 'image/gif') {
    return sharp(buffer, { animated: true, limitInputPixels: MAX_INPUT_PIXELS })
      .gif()
      .toBuffer()
  }

  const pipeline = sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .keepIccProfile()

  switch (mimeType) {
    case 'image/jpeg':
      return pipeline.jpeg({ quality: 90 }).toBuffer()
    case 'image/png':
      return pipeline.png().toBuffer()
    case 'image/webp':
      return pipeline.webp({ quality: 90 }).toBuffer()
    case 'image/avif':
      return pipeline.avif({ quality: 80 }).toBuffer()
    default:
      throw new Error(`Unsupported image MIME type: ${mimeType}`)
  }
}

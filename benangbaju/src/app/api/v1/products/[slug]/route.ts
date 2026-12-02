import { NextResponse } from 'next/server'
import { productService } from '@/modules/products/product.service'
import { ApiErrorCode } from '@/lib/api-errors'
import { safeLogError } from '@/lib/logger'

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params

  try {
    const result = await productService.getProductBySlug(slug)

    if (!result.success) {
      if (result.error?.code === ApiErrorCode.NOT_FOUND) {
        return NextResponse.json(result, { status: 404 })
      }
      return NextResponse.json(result, { status: 500 })
    }

    return NextResponse.json(result)
  } catch (err: unknown) {
    safeLogError('Product Detail API error', err, { slug })
    return NextResponse.json(
      {
        success: false,
        error: { code: ApiErrorCode.INTERNAL_ERROR, message: 'Internal Server Error' },
      },
      { status: 500 }
    )
  }
}

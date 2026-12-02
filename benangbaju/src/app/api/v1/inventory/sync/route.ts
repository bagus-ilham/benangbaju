import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ApiErrorCode } from '@/lib/api-errors'
import { bulkUpdateStock } from '@/modules/products/inventory.repository'
import { safeLogError } from '@/lib/logger'
import { validateInventorySyncPayload } from '@/lib/utils/validation'

// This endpoint receives bulk stock updates from the ERP system.
// It is protected by an API Key check in proxy.ts.
export async function POST(req: Request) {
  try {
    const supabase = createAdminClient()

    let body: { updates?: unknown }
    try {
      body = await req.json()
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: ApiErrorCode.VALIDATION_ERROR,
            message: 'Invalid JSON payload',
          },
        },
        { status: 400 }
      )
    }

    const validation = validateInventorySyncPayload(body?.updates)
    if (!validation.valid) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: ApiErrorCode.VALIDATION_ERROR,
            message: validation.error || 'Invalid payload',
          },
        },
        { status: 400 }
      )
    }

    const updates = (body.updates as Array<{ sku: string; stock: number }>).map((u) => ({
      sku: u.sku.trim(),
      stock: u.stock,
    }))

    const result = await bulkUpdateStock(supabase, updates)

    if (!result.success) {
      return NextResponse.json(result, { status: result.status })
    }

    return NextResponse.json(result, { status: 200 })
  } catch (err: unknown) {
    safeLogError('Inventory Sync API error:', err)
    return NextResponse.json(
      {
        success: false,
        error: { code: ApiErrorCode.INTERNAL_ERROR, message: 'Internal Server Error' },
      },
      { status: 500 }
    )
  }
}

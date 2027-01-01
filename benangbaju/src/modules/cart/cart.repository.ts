import { createServerClient } from '@/lib/supabase/server'

export interface CartItemDbData {
  variant_id: string
  quantity: number
}

export class CartRepository {
  async getOrCreateCartId(userId: string): Promise<string> {
    const supabase = await createServerClient()

    // 1. Try to find existing cart first
    const { data: existingCart } = await supabase
      .from('carts')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle()

    if (existingCart?.id) {
      return existingCart.id
    }

    // 2. Try atomic UPSERT
    const { data: cart, error } = await supabase
      .from('carts')
      .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: false })
      .select('id')
      .single()

    if (!error && cart?.id) {
      return cart.id
    }

    // 3. Fallback to INSERT if ON CONFLICT failed (e.g. Postgres 42P10 missing unique constraint on user_id)
    const { data: insertedCart, error: insertError } = await supabase
      .from('carts')
      .insert({ user_id: userId })
      .select('id')
      .single()

    if (!insertError && insertedCart?.id) {
      return insertedCart.id
    }

    // 4. Final check if inserted by race condition
    const { data: reFetched } = await supabase
      .from('carts')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle()

    if (reFetched?.id) {
      return reFetched.id
    }

    throw error || insertError
  }

  async getCartItems(cartId: string) {
    const supabase = await createServerClient()
    const { data, error } = await supabase
      .from('cart_items')
      .select(
        `
          id, variant_id, quantity,
          product_variants (
            id, sku, name, price, compare_price, price_myr, compare_price_myr, stock, stock_my, is_active,
            product_variant_attrs (attr_name, attr_value),
            products (name, slug, is_active, product_images (url, is_primary))
          )
        `
      )
      .eq('cart_id', cartId)

    if (error) throw error
    if (!data || data.length === 0) return []

    // Prune cart items pointing to deactivated products or deactivated variants
    const staleCartItemIds: string[] = []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const activeData = (data as any[]).filter((item) => {
      const pv = Array.isArray(item.product_variants)
        ? item.product_variants[0]
        : item.product_variants
      const prod = pv
        ? Array.isArray(pv.products)
          ? pv.products[0]
          : pv.products
        : null
      if (!pv || pv.is_active === false || !prod || prod.is_active === false) {
        if (item.id) staleCartItemIds.push(item.id)
        return false
      }
      return true
    })

    if (staleCartItemIds.length > 0) {
      await supabase.from('cart_items').delete().in('id', staleCartItemIds)
    }

    if (activeData.length === 0) return []

    // Check active flash sales for items in cart
    const variantIds = activeData.map((ci) => ci.variant_id).filter(Boolean)
    const flashMap = new Map<string, number>()
    const flashMyrMap = new Map<string, number>()

    if (variantIds.length > 0) {
      const qtyByVariant = new Map<string, number>()
      for (const ci of activeData) {
        if (ci.variant_id) {
          qtyByVariant.set(ci.variant_id, Number(ci.quantity) || 1)
        }
      }

      const nowIso = new Date().toISOString()
      const { data: flashItems } = await supabase
        .from('flash_sale_items')
        .select('variant_id, sale_price, sale_price_myr, quota, sold_count, flash_sales!inner(is_active, starts_at, ends_at, target_market)')
        .in('variant_id', variantIds)
        .eq('flash_sales.is_active', true)
        .lte('flash_sales.starts_at', nowIso)
        .gt('flash_sales.ends_at', nowIso)

      if (flashItems) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        for (const f of flashItems as any[]) {
          const targetMarket = f.flash_sales?.target_market || 'ALL'
          const itemQty = qtyByVariant.get(f.variant_id) || 1
          const hasQuota =
            f.quota === 0 ||
            (f.quota != null && f.sold_count != null && f.sold_count + itemQty <= f.quota)

          if (!hasQuota) continue

          if (targetMarket === 'ALL' || targetMarket === 'ID') {
            flashMap.set(f.variant_id, Number(f.sale_price))
          }
          if (
            (targetMarket === 'ALL' || targetMarket === 'MY') &&
            f.sale_price_myr != null &&
            Number(f.sale_price_myr) > 0
          ) {
            flashMyrMap.set(f.variant_id, Number(f.sale_price_myr))
          }
        }
      }
    }

    return activeData.map((item) => ({
      ...item,
      flash_sale_price: flashMap.get(item.variant_id),
      flash_sale_price_myr: flashMyrMap.get(item.variant_id),
    }))
  }

  async upsertItems(cartId: string, items: CartItemDbData[]) {
    if (!items.length) return
    const supabase = await createServerClient()

    // 1. Fetch existing cart items for this cart
    const { data: existingItems, error: fetchErr } = await supabase
      .from('cart_items')
      .select('id, variant_id, quantity')
      .eq('cart_id', cartId)

    if (fetchErr) throw fetchErr

    const existingMap = new Map((existingItems || []).map((i) => [i.variant_id, i]))

    const toUpdate: { id: string; quantity: number }[] = []
    const toInsert: { cart_id: string; variant_id: string; quantity: number }[] = []

    for (const item of items) {
      const existing = existingMap.get(item.variant_id)
      if (existing) {
        toUpdate.push({ id: existing.id, quantity: item.quantity })
      } else {
        toInsert.push({ cart_id: cartId, variant_id: item.variant_id, quantity: item.quantity })
      }
    }

    // 2. Perform updates for existing items
    if (toUpdate.length > 0) {
      await Promise.all(
        toUpdate.map((u) =>
          supabase.from('cart_items').update({ quantity: u.quantity }).eq('id', u.id)
        )
      )
    }

    // 3. Perform inserts for new items
    if (toInsert.length > 0) {
      const { error: insErr } = await supabase.from('cart_items').insert(toInsert)
      if (insErr) throw insErr
    }
  }

  async replaceItems(cartId: string, items: CartItemDbData[]) {
    const supabase = await createServerClient()

    if (items.length === 0) {
      // Just delete all if items array is empty
      const { error: delError } = await supabase.from('cart_items').delete().eq('cart_id', cartId)
      if (delError) throw delError
      return
    }

    // Try RPC first, fallback to delete + insert if RPC is missing or fails
    const { error: rpcError } = await supabase.rpc('replace_cart_items', {
      p_cart_id: cartId,
      p_items: items as any,
    })

    if (rpcError) {
      // Fallback: Backup existing items before delete
      const { data: oldItems } = await supabase
        .from('cart_items')
        .select('variant_id, quantity')
        .eq('cart_id', cartId)

      const { error: delError } = await supabase.from('cart_items').delete().eq('cart_id', cartId)
      if (delError) throw delError

      const insertData = items.map((i) => ({
        cart_id: cartId,
        variant_id: i.variant_id,
        quantity: i.quantity,
      }))
      const { error: insError } = await supabase.from('cart_items').insert(insertData)
      if (insError) {
        // Rollback restore old items if possible
        if (oldItems && oldItems.length > 0) {
          const restoreData = oldItems.map((i) => ({
            cart_id: cartId,
            variant_id: i.variant_id,
            quantity: i.quantity,
          }))
          await supabase.from('cart_items').insert(restoreData)
        }
        throw insError
      }
    }
  }

  async clearCart(userId: string) {
    const supabase = await createServerClient()
    const { data: cart } = await supabase
      .from('carts')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle()

    if (cart) {
      const { error } = await supabase.from('cart_items').delete().eq('cart_id', cart.id)

      if (error) throw error
    }
  }
}

export const cartRepository = new CartRepository()

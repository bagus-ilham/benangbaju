import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockSingle = vi.fn()
const mockRpc = vi.fn()
const mockFrom = vi.fn()

const mockSupabase = {
  from: mockFrom,
  rpc: mockRpc,
}

vi.mock('@/lib/supabase/server', () => ({
  createServerClient: vi.fn(async () => mockSupabase),
}))

vi.mock('@/lib/logger', () => ({
  safeLogError: vi.fn(),
}))

import { orderRepository } from '../order.repository'

describe('OrderRepository atomic admin stock restoration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: mockSingle,
    })
  })

  it('calls atomic admin_force_cancel_order RPC when admin cancels a processing order (no JS stock loop)', async () => {
    mockSingle.mockResolvedValueOnce({ data: { status: 'processing' }, error: null })
    mockRpc.mockResolvedValueOnce({
      data: { success: true, data: { order_id: 'ord-1', status: 'cancelled' } },
      error: null,
    })

    await orderRepository.adminUpdateStatus('ord-1', 'cancelled')

    expect(mockRpc).toHaveBeenCalledWith('admin_force_cancel_order', {
      p_order_id: 'ord-1',
      p_cancel_reason: 'Dibatalkan oleh Admin',
    })
    // Ensure we never did non-atomic JS product_variants reads/updates
    const touchedTables = mockFrom.mock.calls.map((c) => c[0])
    expect(touchedTables).not.toContain('product_variants')
    expect(touchedTables).not.toContain('stock_mutations')
  })

  it('throws on terminal status transition (already cancelled or completed)', async () => {
    mockSingle.mockResolvedValueOnce({ data: { status: 'cancelled' }, error: null })
    await expect(orderRepository.adminUpdateStatus('ord-2', 'processing')).rejects.toThrow(
      'Invalid state transition'
    )
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('calls atomic admin_process_return_request RPC instead of non-atomic JS stock updates', async () => {
    mockRpc.mockResolvedValueOnce({
      data: { success: true, data: { request_id: 'ret-1', status: 'approved', restored_items: 2 } },
      error: null,
    })

    await orderRepository.adminUpdateReturnRequest('ret-1', {
      status: 'approved',
      adminNotes: 'Disetujui',
      refundAmount: 150000,
    })

    expect(mockRpc).toHaveBeenCalledWith('admin_process_return_request', {
      p_request_id: 'ret-1',
      p_status: 'approved',
      p_admin_notes: 'Disetujui',
      p_refund_amount: 150000,
    })
    const touchedTables = mockFrom.mock.calls.map((c) => c[0])
    expect(touchedTables).not.toContain('product_variants')
  })

  it('throws when admin_process_return_request returns success: false', async () => {
    mockRpc.mockResolvedValueOnce({
      data: { success: false, message: 'Pengajuan retur tidak ditemukan' },
      error: null,
    })

    await expect(
      orderRepository.adminUpdateReturnRequest('ret-missing', { status: 'approved' })
    ).rejects.toThrow('Pengajuan retur tidak ditemukan')
  })
})

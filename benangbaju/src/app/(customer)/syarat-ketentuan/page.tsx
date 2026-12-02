import React, { Suspense } from 'react'
import { Metadata } from 'next'
import { getServerMarket } from '@/lib/server-market'
import { SyaratKetentuanContent } from './SyaratKetentuanContent'

export const metadata: Metadata = {
  title: 'Syarat & Ketentuan — Benangbaju',
  description:
    'Syarat dan ketentuan umum penggunaan situs, pendaftaran akun, pembelian produk, pembayaran QRIS Cross-Border, pengiriman internasional Malaysia, dan kebijakan retur di Benangbaju.',
}

async function SyaratKetentuanServer(): Promise<React.JSX.Element> {
  const market = await getServerMarket()
  return <SyaratKetentuanContent market={market} />
}

export default function SyaratKetentuanPage(): React.JSX.Element {
  return (
    <Suspense fallback={<SyaratKetentuanContent market="ID" />}>
      <SyaratKetentuanServer />
    </Suspense>
  )
}

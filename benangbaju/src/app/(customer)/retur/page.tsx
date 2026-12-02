import React, { Suspense } from 'react'
import { Metadata } from 'next'
import { getServerMarket } from '@/lib/server-market'
import { ReturContent } from './ReturContent'

export const metadata: Metadata = {
  title: 'Kebijakan Pengembalian (Retur) — Benangbaju',
  description:
    'Syarat dan panduan pengajuan retur barang domestik, tukar ukuran, klaim produk cacat, serta kebijakan Final Sale untuk pesanan internasional Malaysia di Benangbaju.',
}

async function ReturServer(): Promise<React.JSX.Element> {
  const market = await getServerMarket()
  return <ReturContent market={market} />
}

export default function ReturPage(): React.JSX.Element {
  return (
    <Suspense fallback={<ReturContent market="ID" />}>
      <ReturServer />
    </Suspense>
  )
}

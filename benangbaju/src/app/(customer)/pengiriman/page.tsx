import React, { Suspense } from 'react'
import { Metadata } from 'next'
import { getServerMarket } from '@/lib/server-market'
import { PengirimanContent } from './PengirimanContent'

export const metadata: Metadata = {
  title: 'Informasi Pengiriman — Benangbaju',
  description:
    'Informasi lengkap tarif, jadwal, cakupan daerah domestik Indonesia & internasional Semenanjung Malaysia, ekspedisi pengiriman, dan kebijakan berat paket Benangbaju.',
}

async function PengirimanServer(): Promise<React.JSX.Element> {
  const market = await getServerMarket()
  return <PengirimanContent market={market} />
}

export default function PengirimanPage(): React.JSX.Element {
  return (
    <Suspense fallback={<PengirimanContent market="ID" />}>
      <PengirimanServer />
    </Suspense>
  )
}

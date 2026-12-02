import React, { Suspense } from 'react'
import { Metadata } from 'next'
import { getServerMarket } from '@/lib/server-market'
import { KontakContent } from './KontakContent'

export const metadata: Metadata = {
  title: 'Hubungi Kami — Benangbaju',
  description:
    'Tim customer service Benangbaju siap membantu informasi produk, ukuran, pengiriman domestik & internasional Malaysia, dan layanan purnajual.',
}

async function KontakServer(): Promise<React.JSX.Element> {
  const market = await getServerMarket()
  return <KontakContent market={market} />
}

export default function KontakPage(): React.JSX.Element {
  return (
    <Suspense fallback={<KontakContent market="ID" />}>
      <KontakServer />
    </Suspense>
  )
}

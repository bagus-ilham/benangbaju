import React, { Suspense } from 'react'
import { Metadata } from 'next'
import { getServerMarket } from '@/lib/server-market'
import { TentangContent } from './TentangContent'

export const metadata: Metadata = {
  title: 'Tentang Kami — Benangbaju',
  description:
    'Kami adalah brand fashion asal Bandung yang berdiri tahun 2021. Benangbaju hadir untuk membantu kamu menunjukkan bahwa kamu dapat mengekspresikan diri lewat sepotong pakaian yang sederhana namun unik.',
}

async function TentangServer(): Promise<React.JSX.Element> {
  const market = await getServerMarket()
  return <TentangContent market={market} />
}

export default function TentangPage(): React.JSX.Element {
  return (
    <Suspense fallback={<TentangContent market="ID" />}>
      <TentangServer />
    </Suspense>
  )
}

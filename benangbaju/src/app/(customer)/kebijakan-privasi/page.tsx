import React, { Suspense } from 'react'
import { Metadata } from 'next'
import { getServerMarket } from '@/lib/server-market'
import { KebijakanPrivasiContent } from './KebijakanPrivasiContent'

export const metadata: Metadata = {
  title: 'Kebijakan Privasi — Benangbaju',
  description:
    'Informasi mengenai bagaimana Benangbaju mengumpulkan, menyimpan, menggunakan, dan melindungi data pribadi pelanggan sesuai regulasi UU PDP Indonesia dan PDPA Malaysia 2010.',
}

async function KebijakanPrivasiServer(): Promise<React.JSX.Element> {
  const market = await getServerMarket()
  return <KebijakanPrivasiContent market={market} />
}

export default function KebijakanPrivasiPage(): React.JSX.Element {
  return (
    <Suspense fallback={<KebijakanPrivasiContent market="ID" />}>
      <KebijakanPrivasiServer />
    </Suspense>
  )
}

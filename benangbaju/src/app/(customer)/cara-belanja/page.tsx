import React, { Suspense } from 'react'
import { Metadata } from 'next'
import { getServerMarket } from '@/lib/server-market'
import { CaraBelanjaContent } from './CaraBelanjaContent'

export const metadata: Metadata = {
  title: 'Cara Belanja — Benangbaju',
  description: 'Ikuti panduan mudah cara berbelanja produk dari Benangbaju secara online.',
}

async function CaraBelanjaServer(): Promise<React.JSX.Element> {
  const market = await getServerMarket()
  return <CaraBelanjaContent market={market} />
}

export default function CaraBelanjaPage(): React.JSX.Element {
  return (
    <Suspense fallback={<CaraBelanjaContent market="ID" />}>
      <CaraBelanjaServer />
    </Suspense>
  )
}

'use client'

import { useSyncExternalStore } from 'react'

const DEFAULT_YEAR = 2026
const emptySubscribe = () => () => {}
const getClientYear = () => new Date().getFullYear()
const getServerYear = () => DEFAULT_YEAR

export function CurrentYear(): React.JSX.Element {
  const year = useSyncExternalStore(emptySubscribe, getClientYear, getServerYear)

  return <>{year}</>
}

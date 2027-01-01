'use client'

import { useMemo, useState } from 'react'

export interface UseClientPaginationResult<T> {
  page: number
  setPage: (page: number) => void
  pageSize: number
  setPageSize: (size: number) => void
  totalItems: number
  totalPages: number
  paginatedItems: T[]
}

/**
 * Reusable client-side pagination hook for Admin & ERP lists/tables.
 * Automatically clamps the active page when search/filter shrinks totalItems
 * (avoiding synchronous setState-in-effect warnings).
 */
export function useClientPagination<T>(
  items: T[],
  options: number | { initialPageSize?: number } = 15
): UseClientPaginationResult<T> {
  const initialPageSize = typeof options === 'number' ? options : (options.initialPageSize ?? 15)
  const [page, setPageState] = useState(1)
  const [pageSize, setPageSizeState] = useState(initialPageSize)

  const totalItems = items.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)

  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return items.slice(start, start + pageSize)
  }, [items, safePage, pageSize])

  const setPage = (nextPage: number) => {
    setPageState(Math.min(Math.max(1, nextPage), totalPages))
  }

  const setPageSize = (nextSize: number) => {
    setPageSizeState(Math.max(1, nextSize))
    setPageState(1)
  }

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    totalPages,
    paginatedItems,
  }
}


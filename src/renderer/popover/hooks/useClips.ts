import { useCallback, useEffect, useRef, useState } from 'react'
import type { Clip, ClipFilter, ClipSortBy } from '../../../shared/types'

export interface UseClipsResult {
  clips: Clip[]
  loading: boolean
  search: string
  filter: ClipFilter
  sortBy: ClipSortBy
  setSearch: (value: string) => void
  setFilter: (value: ClipFilter) => void
  setSortBy: (value: ClipSortBy) => void
  refresh: () => Promise<void>
}

export function useClips(isUnlocked: boolean, folderId: number | null): UseClipsResult {
  const [clips, setClips] = useState<Clip[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const [search, setSearch] = useState<string>('')
  const [filter, setFilter] = useState<ClipFilter>('all')
  const [sortBy, setSortBy] = useState<ClipSortBy>('newest')

  const latestQueryRef = useRef({ search, filter, sortBy, folderId })
  latestQueryRef.current = { search, filter, sortBy, folderId }
  const requestSeqRef = useRef(0)

  const refresh = useCallback(async (): Promise<void> => {
    if (!isUnlocked) {
      setClips([])
      setLoading(false)
      return
    }

    const seq = ++requestSeqRef.current
    setLoading(true)
    try {
      const { search: q, filter: f, sortBy: s, folderId: fId } = latestQueryRef.current
      const result = await window.clipp.queryClips({
        search: q,
        filter: f,
        sortBy: s,
        folderId: fId
      })
      if (seq === requestSeqRef.current) {
        setClips(result)
      }
    } catch (err) {
      console.error('[useClips] Failed to query clips:', err)
      if (seq === requestSeqRef.current) {
        setClips([])
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false)
      }
    }
  }, [isUnlocked])

  // Clear decrypted clips immediately whenever vault locks
  useEffect(() => {
    if (!isUnlocked) {
      requestSeqRef.current += 1
      setClips([])
      setLoading(false)
      return
    }

    const delayMs = search.length > 0 ? 75 : 0
    const timer = window.setTimeout(() => {
      void refresh()
    }, delayMs)

    return () => {
      window.clearTimeout(timer)
    }
  }, [isUnlocked, search, filter, sortBy, folderId, refresh])

  // Refresh live when main process captures, pins, renames, deletes, clears, or cleans clips
  useEffect(() => {
    if (!isUnlocked) {
      return
    }
    return window.clipp.onClipsUpdated(() => {
      void refresh()
    })
  }, [isUnlocked, refresh])

  return {
    clips,
    loading,
    search,
    filter,
    sortBy,
    setSearch,
    setFilter,
    setSortBy,
    refresh
  }
}

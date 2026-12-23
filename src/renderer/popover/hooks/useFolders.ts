import { useCallback, useEffect, useState } from 'react'
import type { Folder } from '../../../shared/types'

export interface UseFoldersResult {
  folders: Folder[]
  refreshFolders: () => Promise<void>
}

export function useFolders(isUnlocked: boolean): UseFoldersResult {
  const [folders, setFolders] = useState<Folder[]>([])

  const refreshFolders = useCallback(async (): Promise<void> => {
    if (!isUnlocked) {
      setFolders([])
      return
    }
    try {
      const list = await window.clipp.listFolders()
      setFolders(list)
    } catch (err) {
      console.error('[useFolders] Failed to load folders:', err)
      setFolders([])
    }
  }, [isUnlocked])

  useEffect(() => {
    if (!isUnlocked) {
      setFolders([])
      return
    }
    void refreshFolders()
    return window.clipp.onFoldersUpdated(() => {
      void refreshFolders()
    })
  }, [isUnlocked, refreshFolders])

  return { folders, refreshFolders }
}

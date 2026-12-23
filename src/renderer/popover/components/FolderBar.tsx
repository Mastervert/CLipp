import React, { useEffect, useRef, useState } from 'react'
import { MAX_FOLDER_NAME_LENGTH, type Folder } from '../../../shared/types'

interface FolderBarProps {
  folders: Folder[]
  selectedFolderId: number | null
  onSelectFolder: (folderId: number | null) => void
  onCreateFolder: (name: string) => Promise<void>
  onRenameFolder: (id: number, name: string) => Promise<void>
  onDeleteFolder: (id: number) => Promise<void>
}

export function FolderBar({
  folders,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder
}: FolderBarProps): React.JSX.Element {
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [renamingId, setRenamingId] = useState<number | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [busy, setBusy] = useState(false)

  const createInputRef = useRef<HTMLInputElement | null>(null)
  const renameInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (creating) {
      createInputRef.current?.focus()
    }
  }, [creating])

  useEffect(() => {
    if (renamingId !== null) {
      renameInputRef.current?.focus()
      renameInputRef.current?.select()
    }
  }, [renamingId])

  const submitCreate = async (): Promise<void> => {
    const trimmed = newName.trim()
    if (!trimmed || busy) {
      setCreating(false)
      setNewName('')
      return
    }
    setBusy(true)
    try {
      await onCreateFolder(trimmed)
      setNewName('')
      setCreating(false)
    } finally {
      setBusy(false)
    }
  }

  const submitRename = async (id: number): Promise<void> => {
    const trimmed = renameDraft.trim()
    if (!trimmed || busy) {
      setRenamingId(null)
      setRenameDraft('')
      return
    }
    setBusy(true)
    try {
      await onRenameFolder(id, trimmed)
      setRenamingId(null)
      setRenameDraft('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex items-center gap-1.5 px-3 pb-2 border-b border-[#E3ECFC] dark:border-slate-800 overflow-x-auto clipp-scroll">
      {/* All Folders Pill */}
      <button
        type="button"
        onClick={() => onSelectFolder(null)}
        className={[
          'flex-shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors',
          selectedFolderId === null
            ? 'bg-[#DCE8FF] dark:bg-blue-900/60 text-[#1D4ED8] dark:text-blue-200'
            : 'bg-white/75 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border border-[#E2ECFC] dark:border-slate-700/80 hover:bg-[#EAF1FF] dark:hover:bg-slate-700'
        ].join(' ')}
      >
        All Folders
      </button>

      {/* User Folder Pills */}
      {folders.map((folder) => {
        const active = selectedFolderId === folder.id
        const isRenaming = renamingId === folder.id

        if (isRenaming) {
          return (
            <input
              key={folder.id}
              ref={renameInputRef}
              type="text"
              data-clipp-inline-input="true"
              maxLength={MAX_FOLDER_NAME_LENGTH}
              value={renameDraft}
              disabled={busy}
              onChange={(e) => setRenameDraft(e.target.value)}
              onBlur={() => void submitRename(folder.id)}
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void submitRename(folder.id)
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  setRenamingId(null)
                  setRenameDraft('')
                }
              }}
              className="flex-shrink-0 w-28 px-2 py-0.5 rounded-lg text-[11px] bg-white dark:bg-slate-800 border border-[#4C82F7] text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          )
        }

        return (
          <div
            key={folder.id}
            onContextMenu={(e) => {
              e.preventDefault()
              setRenamingId(folder.id)
              setRenameDraft(folder.name)
            }}
            className={[
              'group flex-shrink-0 inline-flex items-center gap-1 rounded-lg pl-2 pr-1 py-0.5 text-[11px] font-medium transition-colors',
              active
                ? 'bg-[#DCE8FF] dark:bg-blue-900/60 text-[#1D4ED8] dark:text-blue-200'
                : 'bg-white/75 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border border-[#E2ECFC] dark:border-slate-700/80 hover:bg-[#EAF1FF] dark:hover:bg-slate-700'
            ].join(' ')}
          >
            <button
              type="button"
              onClick={() => onSelectFolder(folder.id)}
              className="flex items-center gap-1 max-w-[110px] truncate py-0.5 focus:outline-none"
              title={`${folder.name} (Right-click to rename)`}
            >
              <svg viewBox="0 0 16 16" fill="none" className="w-3 h-3 flex-shrink-0 opacity-75">
                <path
                  d="M2.2 4.4A1.4 1.4 0 0 1 3.6 3h2.8l1.3 1.4h4.7a1.4 1.4 0 0 1 1.4 1.4v5.8a1.4 1.4 0 0 1-1.4 1.4H3.6a1.4 1.4 0 0 1-1.4-1.4V4.4Z"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="truncate">{folder.name}</span>
            </button>

            <button
              type="button"
              title="Rename folder"
              aria-label={`Rename folder ${folder.name}`}
              onClick={(e) => {
                e.stopPropagation()
                setRenamingId(folder.id)
                setRenameDraft(folder.name)
              }}
              className="p-0.5 rounded opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition-opacity"
            >
              <svg viewBox="0 0 14 14" fill="none" className="w-2.5 h-2.5">
                <path
                  d="M9.6 2.2 11.8 4.4 5 11.2 2.5 11.5 2.8 9 9.6 2.2Z"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <button
              type="button"
              title="Delete folder (clips are kept)"
              aria-label={`Delete folder ${folder.name}`}
              onClick={(e) => {
                e.stopPropagation()
                void onDeleteFolder(folder.id)
              }}
              className="p-0.5 rounded opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-opacity"
            >
              <svg viewBox="0 0 14 14" fill="none" className="w-2.5 h-2.5">
                <path
                  d="M3.5 3.5 10.5 10.5M10.5 3.5 3.5 10.5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
        )
      })}

      {/* Inline + Folder Creator */}
      {creating ? (
        <input
          ref={createInputRef}
          type="text"
          data-clipp-inline-input="true"
          maxLength={MAX_FOLDER_NAME_LENGTH}
          placeholder="Folder name..."
          value={newName}
          disabled={busy}
          onChange={(e) => setNewName(e.target.value)}
          onBlur={() => void submitCreate()}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') {
              e.preventDefault()
              void submitCreate()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              setCreating(false)
              setNewName('')
            }
          }}
          className="flex-shrink-0 w-28 px-2 py-0.5 rounded-lg text-[11px] bg-white dark:bg-slate-800 border border-[#4C82F7] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
        />
      ) : (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex-shrink-0 inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-[11px] font-medium text-[#2563EB] dark:text-blue-400 hover:bg-[#EAF1FF] dark:hover:bg-slate-800 transition-colors"
        >
          <span>+ Folder</span>
        </button>
      )}
    </div>
  )
}

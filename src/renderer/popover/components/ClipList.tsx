import React from 'react'
import type { Clip, ClipFilter, Folder, QuickSelectStyle } from '../../../shared/types'
import { ClipCard } from './ClipCard'

interface ClipListProps {
  listRef: React.RefObject<HTMLDivElement>
  clips: Clip[]
  folders: Folder[]
  loading: boolean
  search: string
  filter: ClipFilter
  selectedFolderId: number | null
  selectedIndex: number
  copiedClipId: number | null
  quickSelectStyle: QuickSelectStyle
  quickSelectMin: number
  quickSelectMax: number
  onSelectIndex: (index: number) => void
  onCopy: (id: number) => void
  onTogglePin: (id: number) => void
  onRename: (id: number, title: string | null) => Promise<void>
  onSetFolder: (id: number, folderId: number | null) => Promise<void>
  onExpand: (clip: Clip) => void
  onOpenLink: (id: number) => void
  onDelete: (id: number) => void
  onClearFilters: () => void
}

export function ClipList({
  listRef,
  clips,
  folders,
  loading,
  search,
  filter,
  selectedFolderId,
  selectedIndex,
  copiedClipId,
  quickSelectStyle,
  quickSelectMin,
  quickSelectMax,
  onSelectIndex,
  onCopy,
  onTogglePin,
  onRename,
  onSetFolder,
  onExpand,
  onOpenLink,
  onDelete,
  onClearFilters
}: ClipListProps): React.JSX.Element {
  const hasActiveFilter =
    search.trim().length > 0 || filter !== 'all' || selectedFolderId !== null

  if (!loading && clips.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#E8F0FE] dark:bg-slate-800 text-[#4C82F7] dark:text-blue-400 flex items-center justify-center mb-3">
          {hasActiveFilter ? (
            <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6">
              <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
              <path
                d="m16 16 4 4"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6">
              <rect
                x="5"
                y="4.5"
                width="14"
                height="16"
                rx="3"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path
                d="M9 4.5h6v2a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-2Z"
                fill="currentColor"
              />
              <path
                d="M8.5 11.5h7M8.5 15h4.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
          )}
        </div>

        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
          {hasActiveFilter ? 'No matches found' : 'Clipboard is empty'}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-[230px] leading-relaxed">
          {hasActiveFilter
            ? 'Try a different keyword or switch back to All clips.'
            : 'Copy something with Ctrl+C to see it here.'}
        </p>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-3 px-3 py-1.5 rounded-full text-xs font-medium text-[#1D4ED8] dark:text-blue-300 bg-[#E8F0FE] dark:bg-blue-950/70 hover:bg-[#DCE8FF] dark:hover:bg-blue-900/70 transition-colors"
          >
            Clear filters
          </button>
        )}
      </div>
    )
  }

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label="Clipboard history"
      className="flex-1 overflow-y-auto clipp-scroll px-3 py-2.5 space-y-2"
    >
      {clips.map((clip, index) => {
        const slot = index + 1
        const quickSelectNumber =
          quickSelectStyle !== 'off' && slot >= quickSelectMin && slot <= quickSelectMax
            ? slot
            : null

        return (
          <ClipCard
            key={clip.id}
            clip={clip}
            folders={folders}
            quickSelectNumber={quickSelectNumber}
            isSelected={index === selectedIndex}
            isCopied={copiedClipId === clip.id}
            onSelect={() => onSelectIndex(index)}
            onCopy={onCopy}
            onTogglePin={onTogglePin}
            onRename={onRename}
            onSetFolder={onSetFolder}
            onExpand={onExpand}
            onOpenLink={onOpenLink}
            onDelete={onDelete}
          />
        )
      })}
    </div>
  )
}

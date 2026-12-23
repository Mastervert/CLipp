import React, { useEffect, useRef, useState } from 'react'
import { MAX_CLIP_TITLE_LENGTH, type Clip, type Folder } from '../../../shared/types'

interface ClipCardProps {
  clip: Clip
  folders: Folder[]
  quickSelectNumber: number | null
  isSelected: boolean
  isCopied: boolean
  onSelect: () => void
  onCopy: (id: number) => void
  onTogglePin: (id: number) => void
  onRename: (id: number, title: string | null) => Promise<void>
  onSetFolder: (id: number, folderId: number | null) => Promise<void>
  onExpand: (clip: Clip) => void
  onOpenLink: (id: number) => void
  onDelete: (id: number) => void
}

function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000))
  if (diffSec < 45) return 'Just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDays = Math.floor(diffHr / 24)
  if (diffDays < 30) return `${diffDays}d ago`
  return new Date(timestampMs).toLocaleDateString()
}

function buildPlainTextPreview(content: string): string {
  const trimmed = content.trim()
  return trimmed.length > 360 ? `${trimmed.slice(0, 360)}…` : trimmed
}

function isExpandableContent(content: string): boolean {
  const trimmed = content.trim()
  if (trimmed.length > 160) return true
  return trimmed.split(/\r?\n/).length > 3
}

export function ClipCard({
  clip,
  folders,
  quickSelectNumber,
  isSelected,
  isCopied,
  onSelect,
  onCopy,
  onTogglePin,
  onRename,
  onSetFolder,
  onExpand,
  onOpenLink,
  onDelete
}: ClipCardProps): React.JSX.Element {
  const cardRef = useRef<HTMLDivElement | null>(null)
  const renameInputRef = useRef<HTMLInputElement | null>(null)

  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(clip.title ?? '')
  const [folderPickerOpen, setFolderPickerOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isSelected && cardRef.current) {
      cardRef.current.scrollIntoView({ block: 'nearest' })
    }
  }, [isSelected])

  useEffect(() => {
    if (editingTitle) {
      renameInputRef.current?.focus()
      renameInputRef.current?.select()
    }
  }, [editingTitle])

  const previewText = buildPlainTextPreview(clip.content)
  const isLink = clip.type === 'link'
  const canExpand = isExpandableContent(clip.content)
  const assignedFolder =
    clip.folderId !== null ? folders.find((f) => f.id === clip.folderId) ?? null : null

  const submitRename = async (): Promise<void> => {
    if (saving) return
    const trimmed = titleDraft.trim()
    const nextTitle = trimmed.length > 0 ? trimmed : null
    if (nextTitle === clip.title) {
      setEditingTitle(false)
      return
    }
    setSaving(true)
    try {
      await onRename(clip.id, nextTitle)
      setEditingTitle(false)
    } finally {
      setSaving(false)
    }
  }

  const handleAssignFolder = async (folderId: number | null): Promise<void> => {
    if (saving) return
    setSaving(true)
    try {
      await onSetFolder(clip.id, folderId)
      setFolderPickerOpen(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      ref={cardRef}
      role="option"
      aria-selected={isSelected}
      onMouseEnter={onSelect}
      onClick={() => {
        if (editingTitle || folderPickerOpen) return
        onCopy(clip.id)
      }}
      className={[
        'group relative rounded-2xl px-3 py-2.5 border cursor-pointer transition-all duration-150',
        isCopied
          ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 shadow-sm'
          : isSelected
            ? 'bg-white dark:bg-slate-800 border-[#8DB4FB] dark:border-blue-500/70 shadow-[0_2px_10px_rgba(76,130,247,0.14)]'
            : 'bg-white/85 dark:bg-slate-800/70 border-[#E2ECFC] dark:border-slate-700/80 hover:bg-white dark:hover:bg-slate-800 hover:border-[#B6D0FB] dark:hover:border-slate-600'
      ].join(' ')}
    >
      {/* Top Row: Optional Quick-Number Badge + Optional Custom Heading or Inline Rename Input */}
      <div className="flex items-start gap-2">
        {quickSelectNumber !== null && (
          <span
            title={`Quick paste #${quickSelectNumber}`}
            className="mt-0.5 flex-shrink-0 min-w-[18px] h-[18px] px-1 rounded-md bg-[#E8F0FE] dark:bg-blue-950/90 border border-[#CFE0FA] dark:border-blue-800/70 text-[#2563EB] dark:text-blue-300 text-[10px] font-bold flex items-center justify-center leading-none"
          >
            {quickSelectNumber}
          </span>
        )}

        <div className="flex-1 min-w-0">
          {editingTitle ? (
            <div className="mb-1.5" onClick={(e) => e.stopPropagation()}>
              <input
                ref={renameInputRef}
                type="text"
                data-clipp-inline-input="true"
                maxLength={MAX_CLIP_TITLE_LENGTH}
                value={titleDraft}
                disabled={saving}
                placeholder="Clip heading (empty to clear)..."
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => void submitRename()}
                onKeyDown={(e) => {
                  e.stopPropagation()
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void submitRename()
                  } else if (e.key === 'Escape') {
                    e.preventDefault()
                    setTitleDraft(clip.title ?? '')
                    setEditingTitle(false)
                  }
                }}
                className="w-full rounded-lg bg-[#F7FAFF] dark:bg-slate-900 border border-[#4C82F7] px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
          ) : clip.title !== null ? (
            <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 truncate mb-0.5">
              {clip.title}
            </p>
          ) : null}

          {/* Strictly plain-text clip preview (never dangerouslySetInnerHTML) */}
          <p
            className={[
              'text-[12.5px] leading-snug break-words whitespace-pre-wrap line-clamp-3 pr-0.5',
              isLink
                ? 'text-[#1D4ED8] dark:text-blue-400 font-medium'
                : 'text-slate-700 dark:text-slate-300'
            ].join(' ')}
          >
            {previewText}
          </p>
        </div>
      </div>

      {/* Compact Inline Folder Picker */}
      {folderPickerOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-2 p-2 rounded-xl bg-[#F2F7FF] dark:bg-slate-900/90 border border-[#D4E2FA] dark:border-slate-700 space-y-1.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Move to folder
            </span>
            <button
              type="button"
              onClick={() => setFolderPickerOpen(false)}
              className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              Close
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAssignFolder(null)}
              className={[
                'px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors',
                clip.folderId === null
                  ? 'bg-[#4C82F7] text-white'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-[#DDE8FB] dark:border-slate-700 hover:bg-[#EAF1FF] dark:hover:bg-slate-700'
              ].join(' ')}
            >
              None
            </button>
            {folders.map((folder) => (
              <button
                key={folder.id}
                type="button"
                disabled={saving}
                onClick={() => void handleAssignFolder(folder.id)}
                className={[
                  'px-2 py-0.5 rounded-md text-[11px] font-medium max-w-[120px] truncate transition-colors',
                  clip.folderId === folder.id
                    ? 'bg-[#4C82F7] text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-[#DDE8FB] dark:border-slate-700 hover:bg-[#EAF1FF] dark:hover:bg-slate-700'
                ].join(' ')}
              >
                {folder.name}
              </button>
            ))}
            {folders.length === 0 && (
              <span className="text-[11px] text-slate-400 dark:text-slate-500 py-0.5">
                Create a folder above first
              </span>
            )}
          </div>
        </div>
      )}

      {/* Footer metadata & hover actions */}
      <div className="mt-2 flex items-center justify-between gap-1.5 min-h-[22px]">
        <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-400 dark:text-slate-500 min-w-0">
          <span className="whitespace-nowrap">{formatRelativeTime(clip.updatedAt)}</span>

          {isLink && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#E8F0FE] dark:bg-blue-950/80 text-[#2563EB] dark:text-blue-300 text-[10px] font-medium">
              Link
            </span>
          )}

          {clip.isPinned && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-amber-100/90 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 text-[10px] font-medium">
              Pinned
            </span>
          )}

          {assignedFolder && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 text-[10px] font-medium max-w-[85px] truncate">
              {assignedFolder.name}
            </span>
          )}

          {clip.copyCount > 1 && (
            <span className="text-[10px]" title={`Used ${clip.copyCount} times`}>
              ×{clip.copyCount}
            </span>
          )}
        </div>

        {/* Copied confirmation or Hover action buttons */}
        {isCopied ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-semibold shadow-sm flex-shrink-0">
            <svg viewBox="0 0 12 12" fill="none" className="w-3 h-3">
              <path
                d="M2.5 6.3 4.8 8.5 9.5 3.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Copied!
          </span>
        ) : (
          <div
            className={[
              'flex items-center gap-0.5 flex-shrink-0 transition-opacity duration-100',
              isSelected || folderPickerOpen
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
            ].join(' ')}
          >
            {/* Expand Full Clip (long clips only) */}
            {canExpand && (
              <button
                type="button"
                title="View full clip"
                aria-label="View full clip"
                onClick={(e) => {
                  e.stopPropagation()
                  onExpand(clip)
                }}
                className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-blue-300 hover:bg-[#E8F0FE] dark:hover:bg-slate-700 transition-colors"
              >
                <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5">
                  <path
                    d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5l-4.2 4.2M2.5 13.5l4.2-4.2"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            )}

            {/* Rename Heading */}
            <button
              type="button"
              title={clip.title ? 'Edit heading' : 'Add heading'}
              aria-label="Edit clip heading"
              onClick={(e) => {
                e.stopPropagation()
                setFolderPickerOpen(false)
                setTitleDraft(clip.title ?? '')
                setEditingTitle(true)
              }}
              className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-blue-300 hover:bg-[#E8F0FE] dark:hover:bg-slate-700 transition-colors"
            >
              <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5">
                <path
                  d="M11.2 2.4 13.6 4.8 5.6 12.8 2.6 13.4 3.2 10.4 11.2 2.4Z"
                  stroke="currentColor"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            {/* Assign to Folder */}
            <button
              type="button"
              title="Assign to folder"
              aria-label="Assign to folder"
              onClick={(e) => {
                e.stopPropagation()
                setEditingTitle(false)
                setFolderPickerOpen((prev) => !prev)
              }}
              className={[
                'p-1 rounded-lg transition-colors',
                folderPickerOpen || assignedFolder
                  ? 'text-[#2563EB] dark:text-blue-300 bg-[#E8F0FE] dark:bg-blue-950/70'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-blue-300 hover:bg-[#E8F0FE] dark:hover:bg-slate-700'
              ].join(' ')}
            >
              <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5">
                <path
                  d="M2.2 4.4A1.4 1.4 0 0 1 3.6 3h2.8l1.3 1.4h4.7a1.4 1.4 0 0 1 1.4 1.4v5.8a1.4 1.4 0 0 1-1.4 1.4H3.6a1.4 1.4 0 0 1-1.4-1.4V4.4Z"
                  stroke="currentColor"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            {/* Open Link (links only) */}
            {isLink && (
              <button
                type="button"
                title="Open link in browser"
                aria-label="Open link in browser"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpenLink(clip.id)
                }}
                className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-blue-300 hover:bg-[#E8F0FE] dark:hover:bg-slate-700 transition-colors"
              >
                <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5">
                  <path
                    d="M9.5 2.5h4v4M13.5 2.5l-6 6M6.5 4H4a1.5 1.5 0 0 0-1.5 1.5V12A1.5 1.5 0 0 0 4 13.5h6.5A1.5 1.5 0 0 0 12 12V9.5"
                    stroke="currentColor"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            )}

            {/* Pin / Unpin */}
            <button
              type="button"
              title={clip.isPinned ? 'Unpin clip' : 'Pin clip (never auto-deleted)'}
              aria-label={clip.isPinned ? 'Unpin clip' : 'Pin clip'}
              onClick={(e) => {
                e.stopPropagation()
                onTogglePin(clip.id)
              }}
              className={[
                'p-1 rounded-lg transition-colors',
                clip.isPinned
                  ? 'text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-blue-300 hover:bg-[#E8F0FE] dark:hover:bg-slate-700'
              ].join(' ')}
            >
              <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5">
                <path
                  d="M9.8 2.4 13.6 6.2l-1.2 1.2-1-.3-2.1 2.1.4 2.2-1 1-2.5-2.5-3 3-.8-.8 3-3L2.9 6.6l1-1 2.2.4 2.1-2.1-.3-1 1.9-.5Z"
                  fill={clip.isPinned ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            {/* Delete */}
            <button
              type="button"
              title="Delete clip"
              aria-label="Delete clip"
              onClick={(e) => {
                e.stopPropagation()
                onDelete(clip.id)
              }}
              className="p-1 rounded-lg text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
            >
              <svg viewBox="0 0 16 16" fill="none" className="w-3.5 h-3.5">
                <path
                  d="M3.5 4.5h9M6.2 4.5V3.3c0-.4.3-.8.8-.8h2c.5 0 .8.4.8.8v1.2M4.8 4.5l.6 8.1c0 .5.4.9.9.9h3.4c.5 0 .9-.4.9-.9l.6-8.1"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

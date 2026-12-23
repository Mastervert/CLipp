import React from 'react'
import type { ClipFilter, ClipSortBy } from '../../../shared/types'

interface FilterBarProps {
  filter: ClipFilter
  sortBy: ClipSortBy
  onFilterChange: (filter: ClipFilter) => void
  onSortChange: (sortBy: ClipSortBy) => void
}

const FILTER_OPTIONS: ReadonlyArray<{ id: ClipFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pinned', label: 'Pinned' },
  { id: 'links', label: 'Links' },
  { id: 'text', label: 'Text' }
]

export function FilterBar({
  filter,
  sortBy,
  onFilterChange,
  onSortChange
}: FilterBarProps): React.JSX.Element {
  return (
    <div className="flex items-center justify-between gap-2 px-3 pb-2">
      {/* Filter Pills */}
      <div className="flex items-center gap-1" role="tablist" aria-label="Filter clips">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onFilterChange(opt.id)}
              className={[
                'px-2.5 py-1 rounded-full text-[11px] font-medium transition-all',
                active
                  ? 'bg-[#4C82F7] text-white shadow-sm'
                  : 'bg-[#EAF1FF] dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-[#DCE8FF] dark:hover:bg-slate-700 hover:text-[#1D4ED8] dark:hover:text-blue-300'
              ].join(' ')}
            >
              {opt.label}
            </button>
          )
        })}
      </div>

      {/* Sort Toggle */}
      <button
        type="button"
        onClick={() => onSortChange(sortBy === 'newest' ? 'most_used' : 'newest')}
        title="Switch sort order"
        className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#1D4ED8] dark:hover:text-blue-300 hover:bg-[#EAF1FF] dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
      >
        <svg viewBox="0 0 16 16" fill="none" className="w-3 h-3">
          <path
            d="M3 4.5h10M5 8h6M7 11.5h2"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <span>{sortBy === 'newest' ? 'Newest' : 'Most Used'}</span>
      </button>
    </div>
  )
}

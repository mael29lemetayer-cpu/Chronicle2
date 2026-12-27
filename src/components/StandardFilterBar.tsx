import React from 'react';
import { Filter, RotateCcw } from 'lucide-react';
import { SearchInput } from './UiPrimitives';

export interface StandardFilterBarProps {
  search: string;
  onSearchChange: (next: string) => void;
  searchPlaceholder: string;
  searchAriaLabel: string;
  count?: { shown: number; total: number };
  /** Primary inline controls shown beside the search bar (e.g., Sort, View switch) */
  primaryControls?: React.ReactNode;
  /** Number of active secondary filters inside the collapsible drawer */
  activeFilterCount: number;
  filtersOpen: boolean;
  onToggleFilters: () => void;
  onResetFilters?: () => void;
  /** Collapsible secondary filter controls */
  drawerContent?: React.ReactNode;
  size?: 'sm' | 'md';
  surface?: 'surface' | 'canvas' | 'surface-2';
}

/**
 * Standardized cross-view Search + Collapsible Filter Bar.
 * Enforces one uniform anatomy across Library, Logs, Entry Sheets, Gallery, Mindmap & Atlas:
 * - Row 1: Search input + primary inline controls + Filters (N) button + Reset button
 * - Row 2: Flat single-elevation filter drawer with hairline divider (zero nested cards)
 */
export function StandardFilterBar({
  search,
  onSearchChange,
  searchPlaceholder,
  searchAriaLabel,
  count,
  primaryControls,
  activeFilterCount,
  filtersOpen,
  onToggleFilters,
  onResetFilters,
  drawerContent,
  size = 'sm',
  surface = 'canvas',
}: StandardFilterBarProps) {
  const hasAnyActive = activeFilterCount > 0 || search.trim().length > 0;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[180px]">
          <SearchInput
            value={search}
            onChange={onSearchChange}
            placeholder={searchPlaceholder}
            ariaLabel={searchAriaLabel}
            size={size}
            surface={surface}
            count={count}
          />
        </div>

        {primaryControls}

        {drawerContent && (
          <button
            type="button"
            onClick={onToggleFilters}
            aria-expanded={filtersOpen}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              filtersOpen || activeFilterCount > 0
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="font-mono tabular-nums text-[11px]">({activeFilterCount})</span>
            )}
          </button>
        )}

        {hasAnyActive && onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--accent)] whitespace-nowrap shrink-0 px-1.5 py-1 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      {drawerContent && filtersOpen && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--canvas)] p-2.5 text-xs space-y-2">
          {drawerContent}
        </div>
      )}
    </div>
  );
}

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Search, X } from 'lucide-react';

export interface UnderlineTabItem<T extends string = string> {
  id: T;
  label: string;
  shortLabel?: string;
  count?: number;
}

interface UnderlineTabsProps<T extends string> {
  items: ReadonlyArray<UnderlineTabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Uniform single-row editorial underline tab bar used across Inbox, Console,
 * Studio, and modals. Zero pills, clean active accent underline, tabular counts.
 */
export function UnderlineTabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
  className = '',
}: UnderlineTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar border-b border-[var(--border)] ${className}`}
    >
      {items.map((tab) => {
        const active = activeId === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative pb-3 pt-1 text-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 ${
              active
                ? 'text-[var(--ink)] font-semibold'
                : 'text-[var(--muted)] font-medium hover:text-[var(--text)]'
            }`}
          >
            {tab.shortLabel ? (
              <>
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </>
            ) : (
              <span>{tab.label}</span>
            )}
            {tab.count !== undefined && tab.count > 0 && (
              <span
                className={`ml-1.5 text-xs font-mono tabular-nums ${
                  active ? 'text-[var(--accent)] font-semibold' : 'text-[var(--muted)] opacity-80'
                }`}
              >
                {tab.count}
              </span>
            )}
            {active && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[var(--accent)]" />
            )}
          </button>
        );
      })}
    </div>
  );
}

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
  inputClassName?: string;
  autoFocus?: boolean;
  size?: 'sm' | 'md';
  surface?: 'surface' | 'surface-2' | 'canvas';
  count?: { shown: number; total: number };
}

/**
 * Single uniform search bar used across every list in the app.
 * Lightly configurable via size, surface, and optional live match counter,
 * with built-in Escape-to-clear and Clear (×) button.
 */
export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  ariaLabel,
  className = '',
  inputClassName = '',
  autoFocus,
  size = 'md',
  surface = 'surface',
  count,
}: SearchInputProps) {
  const isSm = size === 'sm';
  const surfaceBg =
    surface === 'surface-2'
      ? 'bg-[var(--surface-2)]'
      : surface === 'canvas'
        ? 'bg-[var(--canvas)]'
        : 'bg-[var(--surface)]';
  const showCount = Boolean(count && value.trim().length > 0);
  const rightPadding = showCount && value ? 'pr-16' : value ? 'pr-8' : 'pr-3';

  return (
    <div className={`relative ${className}`}>
      <Search
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-[var(--muted)] ${
          isSm ? 'left-2.5 h-3.5 w-3.5' : 'left-3 h-4 w-4'
        }`}
        aria-hidden="true"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.stopPropagation();
            onChange('');
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        className={`w-full border border-[var(--border)] ${surfaceBg} text-[var(--text)] placeholder:text-[var(--muted)]/85 outline-none transition-[border-color,box-shadow] duration-150 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15 ${
          isSm ? 'rounded-lg py-1.5 pl-8 text-xs' : 'rounded-xl py-2 pl-9 text-sm'
        } ${rightPadding} ${inputClassName}`}
      />
      {(showCount || value) && (
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {showCount && count && (
            <span className="text-[11px] font-mono tabular-nums text-[var(--muted)] pointer-events-none">
              {count.shown}/{count.total}
            </span>
          )}
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="Clear search"
              className="rounded-md p-0.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              <X className={isSm ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface ModalSheetProps {
  open?: boolean;
  onClose: () => void;
  title: string;
  icon?: React.ReactNode;
  maxWidthClass?: string;
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Uniform accessible dialog container with Escape-to-close, backdrop dismiss,
 * mobile-safe viewport sizing, and optional sticky footer.
 */
export function ModalSheet({
  open = true,
  onClose,
  title,
  icon,
  maxWidthClass = 'max-w-xl',
  headerExtra,
  footer,
  children,
}: ModalSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const modalNode = (
    <div
      className="chronicle-backdrop-enter fixed inset-0 z-[96] flex items-center justify-center bg-black/50 p-2.5 sm:p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        className={`chronicle-modal-enter flex max-h-[min(90dvh,calc(100dvh-1.25rem))] sm:max-h-[88dvh] w-full ${maxWidthClass} flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden`}
      >
        <div className="shrink-0 flex items-center justify-between gap-2.5 border-b border-[var(--border)] px-4 sm:px-5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon}
            <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--text)] truncate">
              {title}
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {headerExtra}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        {children}
        {footer && (
          <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 sm:px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'accent';
  busy?: boolean;
}

/**
 * Uniform confirmation dialog built on ModalSheet for permanent purges,
 * safety snapshot restores, and irreversible actions.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'accent',
  busy = false,
}: ConfirmDialogProps) {
  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={title}
      maxWidthClass="max-w-md"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)] disabled:opacity-50 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer ${
              tone === 'danger'
                ? 'bg-[var(--danger)] hover:opacity-90'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'
            }`}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="px-4 sm:px-5 py-4 text-sm text-[var(--ink-muted)] leading-relaxed">
        {description}
      </div>
    </ModalSheet>
  );
}

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Uniform empty-state surface across Library, Inbox, Theories, Gallery, and Logs.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] text-center ${
        compact ? 'px-4 py-7' : 'px-6 py-11'
      } ${className}`}
    >
      {icon && (
        <div className="mx-auto mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--muted)]">
          {icon}
        </div>
      )}
      <p className="text-sm font-semibold text-[var(--ink)]">{title}</p>
      {description && (
        <p className="mx-auto mt-1 max-w-md text-xs text-[var(--muted)] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

interface ProgressiveListFooterProps {
  shownCount: number;
  totalCount: number;
  remainingCount: number;
  nextStepCount: number;
  onShowMore: () => void;
  onShowAll: () => void;
  itemLabel?: string;
}

/**
 * Uniform pagination footer for progressively rendered large lists.
 */
export function ProgressiveListFooter({
  shownCount,
  totalCount,
  remainingCount,
  nextStepCount,
  onShowMore,
  onShowAll,
  itemLabel = 'items',
}: ProgressiveListFooterProps) {
  if (remainingCount <= 0) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs">
      <span className="text-[var(--ink-muted)] font-mono tabular-nums">
        Showing {shownCount} of {totalCount} {itemLabel}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onShowMore}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
        >
          Show {nextStepCount} more
        </button>
        {remainingCount > nextStepCount && (
          <button
            type="button"
            onClick={onShowAll}
            className="rounded-lg px-2.5 py-1 font-medium text-[var(--ink-muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
          >
            Show all ({totalCount})
          </button>
        )}
      </div>
    </div>
  );
}


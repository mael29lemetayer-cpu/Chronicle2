import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';

interface StudioAccordionSectionProps {
  id?: string;
  emoji?: string;
  title: string;
  subtitle?: string;
  meta?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  children: React.ReactNode;
  className?: string;
}

export function StudioAccordionSection({
  id,
  emoji,
  title,
  subtitle,
  meta,
  open,
  defaultOpen = false,
  onToggle,
  children,
  className = '',
}: StudioAccordionSectionProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (!isControlled) {
      setInternalOpen(next);
    }
    onToggle?.(next);
  };

  return (
    <section
      id={id}
      className={`surface-card rounded-xl overflow-hidden transition-colors ${
        isOpen ? 'border-[var(--accent)]/40' : 'hover:border-[var(--border-strong)]'
      } ${className}`}
    >
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left cursor-pointer hover:bg-[var(--surface-subtle)]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-inset"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {emoji && (
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)]/85 text-[15px] leading-none"
            >
              {emoji}
            </span>
          )}
          <div className="min-w-0 flex flex-col">
            <div className="flex min-w-0 items-baseline gap-2.5 flex-wrap">
              <h2 className="font-display text-[15px] font-semibold text-[var(--ink)] truncate">
                {title}
              </h2>
              {meta && (
                <span className="text-xs text-[var(--ink-muted)] font-mono-code tabular-nums truncate">
                  {meta}
                </span>
              )}
            </div>
            {subtitle && (
              <span className="text-[11.5px] text-[var(--ink-muted)] truncate mt-0.5">
                {subtitle}
              </span>
            )}
          </div>
        </div>
        <ChevronRight
          className={`h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ${
            isOpen ? 'rotate-90 text-[var(--accent)]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div className="border-t border-[var(--border)] px-4 py-4 sm:px-5 sm:py-5 flex flex-col gap-4">
          {children}
        </div>
      )}
    </section>
  );
}

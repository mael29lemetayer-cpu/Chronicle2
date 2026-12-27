import React from 'react';
import { Keyboard } from 'lucide-react';
import { ModalSheet } from './UiPrimitives';
import { SHORTCUT_GROUPS } from '../utils/keyboardShortcuts';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export function KeyboardShortcutsModal({ open, onClose }: KeyboardShortcutsModalProps) {
  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Keyboard Shortcuts"
      icon={<Keyboard className="h-4 w-4 text-[var(--accent)] shrink-0" />}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-5 p-4 sm:p-5">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.title} className="space-y-2">
            <h3 className="text-xs font-semibold text-[var(--ink-muted)]">{group.title}</h3>
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--canvas)]/60">
              {group.items.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--ink)]">{item.label}</div>
                    {item.detail && (
                      <div className="text-xs text-[var(--ink-muted)] mt-0.5">{item.detail}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {item.keys.map((k, idx) => (
                      <React.Fragment key={`${item.label}_${k}_${idx}`}>
                        {idx > 0 && (
                          <span className="text-[11px] text-[var(--ink-muted)]">+</span>
                        )}
                        <kbd className="inline-flex min-w-[26px] items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 font-mono-code text-[11px] font-semibold text-[var(--ink)] shadow-2xs">
                          {k}
                        </kbd>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}

        <p className="text-xs text-[var(--ink-muted)]">
          Single-key shortcuts pause automatically while typing in inputs, search fields, or open dialogs.
        </p>
      </div>
    </ModalSheet>
  );
}

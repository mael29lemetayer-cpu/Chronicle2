import React, { useMemo } from 'react';
import type { Entry, Kind } from '../types/chronicle';
import {
  tokenizeClickableFormula,
  tokenizePlainEntryMentions,
} from '../engine/workspaceHelpers';
import { useHoverPreview } from './HoverPreviewProvider';

interface ClickableFormulaTextProps {
  text: string;
  entries: Entry[];
  kinds: Kind[];
  onClickEntry: (entryId: string) => void;
  matchPlainNames?: boolean;
  className?: string;
}

export function ClickableFormulaText({
  text,
  entries,
  kinds,
  onClickEntry,
  matchPlainNames = false,
  className = '',
}: ClickableFormulaTextProps) {
  const tokens = useMemo(
    () =>
      matchPlainNames
        ? tokenizePlainEntryMentions(text, entries, kinds)
        : tokenizeClickableFormula(text, entries, kinds),
    [text, entries, kinds, matchPlainNames],
  );
  const { showPreview, hidePreview } = useHoverPreview();

  return (
    <span className={className}>
      {tokens.map((tok, idx) =>
        tok.type === 'entry' ? (
          <button
            key={`${tok.entryId}_${idx}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              hidePreview();
              onClickEntry(tok.entryId);
            }}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') {
                showPreview(tok.entryId, e.currentTarget.getBoundingClientRect());
              }
            }}
            onPointerLeave={hidePreview}
            style={{ color: tok.color }}
            className="inline font-semibold underline decoration-dotted underline-offset-2 hover:decoration-solid hover:brightness-90 transition-all cursor-pointer"
          >
            {tok.text}
          </button>
        ) : (
          <React.Fragment key={idx}>{tok.text}</React.Fragment>
        ),
      )}
    </span>
  );
}

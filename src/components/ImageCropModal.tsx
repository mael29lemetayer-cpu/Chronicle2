import React from 'react';
import type { CompressedImageResult } from '../data/mediaStore';
import type { CropAspectKey } from '../utils/imageEditorMath';
import { ImageCropEditor } from './ImageCropEditor';
import { ModalSheet } from './UiPrimitives';

interface ImageCropModalProps {
  open: boolean;
  title: string;
  sourceUrl: string | null;
  originalBytes?: number;
  initialAspect?: CropAspectKey;
  maxPx?: number;
  quality?: number;
  confirmLabel?: string;
  onConfirm: (result: CompressedImageResult) => void | Promise<void>;
  onClose: () => void;
}

export function ImageCropModal({
  open,
  title,
  sourceUrl,
  originalBytes,
  initialAspect = 'free',
  maxPx = 1440,
  quality = 0.86,
  confirmLabel = 'Save Image',
  onConfirm,
  onClose,
}: ImageCropModalProps) {
  if (!open || !sourceUrl) return null;

  return (
    <ModalSheet open={open} onClose={onClose} title={title} maxWidthClass="max-w-2xl">
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
        <ImageCropEditor
          sourceUrl={sourceUrl}
          originalBytes={originalBytes}
          initialAspect={initialAspect}
          maxPx={maxPx}
          quality={quality}
          confirmLabel={confirmLabel}
          cancelLabel="Cancel"
          stageMaxHeight={320}
          onConfirm={async (result) => {
            await onConfirm(result);
            onClose();
          }}
          onCancel={onClose}
        />
      </div>
    </ModalSheet>
  );
}

import React from 'react';
import {
  Anchor,
  Award,
  BookMarked,
  BookOpen,
  Camera,
  Castle,
  Coins,
  Compass,
  Crown,
  Eye,
  Feather,
  Flame,
  Gem,
  Ghost,
  Globe,
  Heart,
  HelpCircle,
  Key,
  KeyRound,
  Landmark,
  Layers,
  MapPin,
  Moon,
  Orbit,
  Scale,
  Scroll,
  Shield,
  Skull,
  Sparkles,
  Star,
  Sun,
  Swords,
  Tag,
  User,
  Users,
  Wand2,
  Zap,
} from 'lucide-react';
import type { Kind, MapNodeShape, MediaItem } from '../types/chronicle';
import { useMediaUrl } from '../hooks/useMediaUrl';

const ICON_MAP: Record<
  string,
  React.ComponentType<{ className?: string; style?: React.CSSProperties }>
> = {
  User,
  Users,
  Shield,
  Gem,
  MapPin,
  Sparkles,
  BookOpen,
  BookMarked,
  HelpCircle,
  Swords,
  Compass,
  Coins,
  Flame,
  Eye,
  Crown,
  Key,
  KeyRound,
  Landmark,
  Scroll,
  Star,
  Tag,
  Ghost,
  Skull,
  Moon,
  Sun,
  Feather,
  Anchor,
  Castle,
  Scale,
  Heart,
  Wand2,
  Globe,
  Zap,
  Layers,
  Orbit,
  Award,
};

export const AVAILABLE_KIND_ICONS = Object.keys(ICON_MAP);

export const AVAILABLE_NODE_SHAPES: Array<{ value: MapNodeShape; label: string }> = [
  { value: 'circle', label: 'Circle' },
  { value: 'rounded', label: 'Soft Pill' },
  { value: 'square', label: 'Square' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'hexagon', label: 'Hexagon' },
  { value: 'pentagon', label: 'Pentagon' },
  { value: 'octagon', label: 'Octagon' },
  { value: 'triangle', label: 'Triangle' },
  { value: 'star', label: 'Star' },
  { value: 'shield', label: 'Shield' },
];

export function ShapePreview({
  shape,
  color = 'currentColor',
  className = 'w-4 h-4',
}: {
  shape: MapNodeShape;
  color?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {shape === 'circle' && <circle cx="12" cy="12" r="8.5" />}
      {shape === 'rounded' && <rect x="3.5" y="5.5" width="17" height="13" rx="6" />}
      {shape === 'square' && <rect x="4" y="4" width="16" height="16" rx="2.5" />}
      {shape === 'diamond' && <polygon points="12,3 21,12 12,21 3,12" />}
      {shape === 'hexagon' && <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" />}
      {shape === 'pentagon' && <polygon points="12,3 20.5,9.2 17.3,19.5 6.7,19.5 3.5,9.2" />}
      {shape === 'octagon' && (
        <polygon points="8.2,3.5 15.8,3.5 20.5,8.2 20.5,15.8 15.8,20.5 8.2,20.5 3.5,15.8 3.5,8.2" />
      )}
      {shape === 'triangle' && <polygon points="12,3.5 20.5,19.5 3.5,19.5" />}
      {shape === 'star' && (
        <polygon points="12,3 14.8,8.7 21,9.6 16.5,14 17.6,20.2 12,17.2 6.4,20.2 7.5,14 3,9.6 9.2,8.7" />
      )}
      {shape === 'shield' && (
        <path d="M12 3.2 L19.5 6.2 V11.5 C19.5 16.2 16.3 19.3 12 21 C7.7 19.3 4.5 16.2 4.5 11.5 V6.2 Z" />
      )}
    </svg>
  );
}

export function KindIcon({
  name,
  className = 'w-4 h-4',
  style,
}: {
  name: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = ICON_MAP[name] ?? Tag;
  return <Icon className={className} style={style} />;
}

export function shapeRadiusClass(shape: MapNodeShape): string {
  switch (shape) {
    case 'square':
      return 'rounded-md';
    case 'rounded':
      return 'rounded-xl';
    case 'diamond':
    case 'triangle':
    case 'star':
      return 'rounded-lg';
    case 'hexagon':
    case 'pentagon':
    case 'octagon':
    case 'shield':
      return 'rounded-xl';
    default:
      return 'rounded-full';
  }
}

export function MediaImage({
  blobKey,
  dataUrl,
  alt,
  focalX = 50,
  focalY = 50,
  className = 'w-full h-full object-cover',
}: {
  blobKey?: string | null;
  dataUrl?: string | null;
  alt: string;
  focalX?: number;
  focalY?: number;
  className?: string;
}) {
  const src = useMediaUrl(blobKey, dataUrl);
  if (!src) return null;
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      style={{ objectPosition: `${focalX}% ${focalY}%` }}
      className={className}
    />
  );
}

function portraitRadiusClass(kind: Kind): string {
  const pref = kind.portraitShape ?? 'inherit';
  if (pref === 'circle') return 'rounded-full';
  if (pref === 'square') return 'rounded-sm';
  if (pref === 'rounded' || pref === 'tall') return 'rounded-xl';
  return shapeRadiusClass(kind.shape);
}

export function EntryAvatar({
  name,
  kind,
  mediaItem,
  inactive,
  size = 'md',
  disablePortrait = false,
  onClick,
  editable = false,
}: {
  name: string;
  kind: Kind;
  mediaItem?: MediaItem | null;
  inactive?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  disablePortrait?: boolean;
  onClick?: () => void;
  editable?: boolean;
}) {
  const resolvedSrc = useMediaUrl(
    !disablePortrait && kind.allowPortrait !== false ? mediaItem?.blobKey : null,
    !disablePortrait && kind.allowPortrait !== false ? mediaItem?.dataUrl : null,
  );
  const isTall = (kind.portraitShape ?? 'inherit') === 'tall' && Boolean(resolvedSrc);

  const dims =
    size === 'xs'
      ? 'w-5 h-5 text-[10px]'
      : size === 'sm'
        ? isTall
          ? 'w-6 h-8 text-xs'
          : 'w-7 h-7 text-xs'
        : size === 'lg'
          ? isTall
            ? 'w-16 h-22 sm:w-20 sm:h-28 text-xl'
            : 'w-16 h-16 sm:w-20 sm:h-20 text-xl'
          : isTall
            ? 'w-8 h-11 text-sm'
            : 'w-9 h-9 text-sm';

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const radius = portraitRadiusClass(kind);
  const focalX = mediaItem?.focalX ?? 50;
  const focalY = mediaItem?.focalY ?? 50;

  const content = resolvedSrc ? (
    <div
      className={`relative ${dims} ${radius} overflow-hidden shrink-0 border border-[var(--border)] bg-[var(--surface-subtle)] ${inactive ? 'grayscale opacity-65' : ''}`}
    >
      <img
        src={resolvedSrc}
        alt={name}
        referrerPolicy="no-referrer"
        style={{ objectPosition: `${focalX}% ${focalY}%` }}
        className="w-full h-full object-cover"
      />
      {editable && (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-black/50 py-0.5 text-white opacity-0 group-hover/avatar:opacity-100 group-focus-visible/avatar:opacity-100 transition-opacity"
        >
          <Camera className="w-3 h-3" />
        </span>
      )}
    </div>
  ) : (
    <div
      className={`relative ${dims} ${radius} shrink-0 flex items-center justify-center font-semibold text-white select-none ${inactive ? 'grayscale opacity-60' : ''}`}
      style={{ backgroundColor: kind.color }}
      aria-hidden={onClick ? undefined : true}
    >
      <span>{initials || kind.sigil}</span>
      {editable && (
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center rounded-[inherit] bg-black/45 text-white opacity-0 group-hover/avatar:opacity-100 group-focus-visible/avatar:opacity-100 transition-opacity"
        >
          <Camera className="w-4 h-4" />
        </span>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={resolvedSrc ? `Edit portrait for ${name}` : `Add portrait for ${name}`}
        aria-label={resolvedSrc ? `Edit portrait for ${name}` : `Add portrait for ${name}`}
        className="group/avatar relative shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return content;
}

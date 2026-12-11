import { useEffect, useState } from 'react';
import type { PresenceState } from '../types/skillswap';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  availableNow?: boolean;
  presenceState?: PresenceState;
  presenceLabel?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-12 w-12 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-20 w-20 text-xl',
};

const PRESENCE_DOT_COLORS: Record<PresenceState, string> = {
  online: 'bg-emerald-400',
  recently_seen: 'bg-slate-400',
  offline: 'bg-rose-500',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function Avatar({
  name,
  src,
  size = 'md',
  availableNow,
  presenceState,
  presenceLabel,
}: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const showImage = Boolean(src && !failed);
  const dotColor = presenceState
    ? PRESENCE_DOT_COLORS[presenceState]
    : availableNow
    ? 'bg-emerald-400'
    : null;
  const dotTitle =
    presenceLabel ?? (availableNow ? 'Available for sessions' : undefined);

  return (
    <div className="relative shrink-0">
      {showImage ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover ring-1 ring-white/15 bg-[#192247]`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_CLASSES[size]} flex items-center justify-center rounded-full bg-gradient-to-br from-violet-600/80 to-indigo-700/80 font-display font-semibold text-white ring-1 ring-white/15`}
        >
          {getInitials(name)}
        </div>
      )}
      {dotColor && (
        <span
          title={dotTitle}
          aria-label={dotTitle}
          className={`absolute -bottom-0.5 -right-0.5 block h-3 w-3 rounded-full border-2 border-[#121833] ${dotColor}`}
        />
      )}
    </div>
  );
}


import type { EditableSkillCategory, PresenceState } from '../types/skillswap';

export const RECENTLY_SEEN_WINDOW_MS = 15 * 60 * 1000;

export interface PresenceStatusInfo {
  state: PresenceState;
  label: string;
  shortLabel: string;
  dotClass: string;
  textClass: string;
  badgeClass: string;
}

export function formatSkillDisplayName(
  category: EditableSkillCategory | (string & {}),
  specialization?: string
): string {
  const cleanSpec = (specialization ?? '').trim();
  if (!cleanSpec) return category;
  if (cleanSpec.toLowerCase().startsWith(category.toLowerCase())) {
    return cleanSpec;
  }
  return `${category}: ${cleanSpec}`;
}

export function resolvePresenceStatus(input: {
  isOnline?: boolean;
  lastSeenAt?: string | null;
  nowMs?: number;
}): PresenceStatusInfo {
  if (input.isOnline) {
    return {
      state: 'online',
      label: 'Online',
      shortLabel: 'Online',
      dotClass: 'bg-emerald-400',
      textClass: 'text-emerald-300',
      badgeClass: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200',
    };
  }

  const nowMs = input.nowMs ?? Date.now();
  const rawLastSeen = (input.lastSeenAt ?? '').trim();
  if (rawLastSeen) {
    const parsedMs = Date.parse(rawLastSeen);
    if (Number.isFinite(parsedMs)) {
      const elapsedMs = Math.max(0, nowMs - parsedMs);
      if (elapsedMs <= RECENTLY_SEEN_WINDOW_MS) {
        const mins = Math.floor(elapsedMs / 60_000);
        const rel = mins <= 0 ? 'just now' : `${mins}m ago`;
        return {
          state: 'recently_seen',
          label: `Recently seen · ${rel}`,
          shortLabel: 'Recently seen',
          dotClass: 'bg-slate-400',
          textClass: 'text-slate-300',
          badgeClass: 'border-slate-400/30 bg-slate-500/15 text-slate-300',
        };
      }
    }
  }

  return {
    state: 'offline',
    label: 'Offline',
    shortLabel: 'Offline',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-300',
    badgeClass: 'border-rose-500/30 bg-rose-500/15 text-rose-200',
  };
}

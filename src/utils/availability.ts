export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

export const TIME_BLOCKS = [
  { id: 'Mornings', short: 'Morning', range: '8a–12p' },
  { id: 'Afternoons', short: 'Afternoon', range: '12p–5p' },
  { id: 'Evenings', short: 'Evening', range: '5p–9p' },
] as const;
export type TimeBlockId = (typeof TIME_BLOCKS)[number]['id'];

export function formatAvailabilitySlot(day: WeekDay, block: TimeBlockId): string {
  return `${day} ${block}`;
}

export const ALL_STANDARD_SLOTS: string[] = WEEK_DAYS.flatMap((day) =>
  TIME_BLOCKS.map((block) => formatAvailabilitySlot(day, block.id))
);

export const AVAILABILITY_PRESETS: {
  id: string;
  label: string;
  slots: string[];
}[] = [
  {
    id: 'weekday-evenings',
    label: 'Weekday Evenings',
    slots: ['Mon Evenings', 'Tue Evenings', 'Wed Evenings', 'Thu Evenings', 'Fri Evenings'],
  },
  {
    id: 'weekends',
    label: 'Weekends',
    slots: [
      'Sat Mornings',
      'Sat Afternoons',
      'Sat Evenings',
      'Sun Mornings',
      'Sun Afternoons',
      'Sun Evenings',
    ],
  },
  {
    id: 'mornings',
    label: 'Weekday Mornings',
    slots: ['Mon Mornings', 'Tue Mornings', 'Wed Mornings', 'Thu Mornings', 'Fri Mornings'],
  },
];

export function toggleAvailabilitySlot(current: string[], slot: string): string[] {
  const exists = current.some((s) => s.toLowerCase() === slot.toLowerCase());
  if (exists) {
    return current.filter((s) => s.toLowerCase() !== slot.toLowerCase());
  }
  return [...current, slot];
}

export function isPresetActive(current: string[], presetSlots: string[]): boolean {
  const lowerSet = new Set(current.map((s) => s.toLowerCase()));
  return presetSlots.every((slot) => lowerSet.has(slot.toLowerCase()));
}

export function applyAvailabilityPreset(current: string[], presetSlots: string[]): string[] {
  if (isPresetActive(current, presetSlots)) {
    const removeSet = new Set(presetSlots.map((s) => s.toLowerCase()));
    return current.filter((s) => !removeSet.has(s.toLowerCase()));
  }
  const next = [...current];
  const existing = new Set(current.map((s) => s.toLowerCase()));
  for (const slot of presetSlots) {
    if (!existing.has(slot.toLowerCase())) {
      next.push(slot);
      existing.add(slot.toLowerCase());
    }
  }
  return next;
}

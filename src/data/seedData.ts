import type { EditableSkillCategory, SkillCategory, UserProfile } from '../types/skillswap';

export const EDITABLE_SKILL_CATEGORIES: EditableSkillCategory[] = [
  'Technology',
  'Design',
  'Education',
  'Music',
  'Languages',
  'Business',
  'Marketing',
  'Arts & Crafts',
  'Sports & Fitness',
  'Cooking',
  'Photography',
  'Writing',
  'Personal Development',
  'Finance',
  'Other',
];

export const SKILL_CATEGORIES: SkillCategory[] = [
  'All Skills',
  ...EDITABLE_SKILL_CATEGORIES,
];

export const AVAILABILITY_SLOTS = [
  'Mon Evenings',
  'Tue Evenings',
  'Wed Evenings',
  'Thu Evenings',
  'Fri Afternoons',
  'Sat Mornings',
  'Sun Afternoons',
];

export function createBlankUserProfile(overrides?: Partial<UserProfile>): UserProfile {
  const uname = overrides?.username ?? '';
  return {
    id: overrides?.id || crypto.randomUUID(),
    authUserId: overrides?.authUserId,
    username: uname,
    displayName: overrides?.displayName ?? uname,
    photoURL: overrides?.photoURL ?? '',
    bio: overrides?.bio ?? '',
    languages: overrides?.languages ?? [],
    locationLabel: overrides?.locationLabel ?? '',
    locationVisibility: overrides?.locationVisibility ?? 'city',
    distanceKm: overrides?.distanceKm,
    teachingSkills: overrides?.teachingSkills ?? [],
    learningSkills: overrides?.learningSkills ?? [],
    availability: overrides?.availability ?? [],
    availableNow: overrides?.availableNow ?? false,
    sessionFormats: overrides?.sessionFormats ?? ['online'],
    preferredStyle: overrides?.preferredStyle ?? '',
    learningGoals: overrides?.learningGoals ?? '',
    ratingAvg: overrides?.ratingAvg ?? 0,
    ratingCount: overrides?.ratingCount ?? 0,
    completedSwaps: overrides?.completedSwaps ?? 0,
    profileComplete: overrides?.profileComplete ?? 25,
    isDemo: false,
    createdAt: overrides?.createdAt ?? new Date().toISOString(),
  };
}

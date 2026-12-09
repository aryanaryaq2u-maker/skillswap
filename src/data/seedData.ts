import type { SkillCategory, UserProfile } from '../types/skillswap';

export const SKILL_CATEGORIES: SkillCategory[] = [
  'All Skills',
  'Design',
  'Guitar',
  'Spanish',
  'Coding',
  'Video Editing',
  'Mathematics',
  'Excel',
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
  return {
    id: overrides?.id || '00000000-0000-4000-8000-000000000001',
    authUserId: overrides?.authUserId,
    displayName: overrides?.displayName ?? 'John Doe',
    email: overrides?.email ?? '',
    emailVerified: overrides?.emailVerified ?? false,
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
    profileComplete: overrides?.profileComplete ?? 15,
    isDemo: false,
    createdAt: overrides?.createdAt ?? new Date().toISOString(),
  };
}

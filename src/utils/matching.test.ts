import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeterministicRoadmap,
  computeMatchScore,
  computeProfileCompletion,
  filterProfiles,
  validateAiMatchJson,
  validateRoadmapJson,
} from './matching';
import type { UserProfile } from '../types/skillswap';

const john: UserProfile = {
  id: 'u-john',
  username: 'john_doe',
  displayName: 'John Doe',
  photoURL: '',
  bio: 'Applied mathematics tutor helping learners master calculus and data logic.',
  languages: ['English'],
  locationLabel: 'New York, NY',
  locationVisibility: 'city',
  distanceKm: 5,
  teachingSkills: [{ name: 'Education: Mathematics', category: 'Education', specialization: 'Mathematics', level: 'Advanced' }],
  learningSkills: [{ name: 'Photography: Video Editing', category: 'Photography', specialization: 'Video Editing', level: 'Beginner' }],
  availability: ['Tue Evenings', 'Sat Mornings'],
  availableNow: true,
  sessionFormats: ['online', 'in-person'],
  preferredStyle: 'Step-by-step practice problems',
  learningGoals: 'Edit crisp 2-minute tutorials',
  ratingAvg: 4.9,
  ratingCount: 14,
  completedSwaps: 14,
  profileComplete: 100,
  createdAt: '2026-01-01T00:00:00Z',
};

const jane: UserProfile = {
  id: 'u-jane',
  username: 'jane_doe',
  displayName: 'Jane Doe',
  photoURL: '',
  bio: 'Video editor looking to strengthen quantitative reasoning.',
  languages: ['English', 'Spanish'],
  locationLabel: 'Boston, MA',
  locationVisibility: 'city',
  distanceKm: 14,
  teachingSkills: [{ name: 'Photography: Video Editing', category: 'Photography', specialization: 'Video Editing', level: 'Advanced' }],
  learningSkills: [{ name: 'Education: Mathematics', category: 'Education', specialization: 'Mathematics', level: 'Beginner' }],
  availability: ['Tue Evenings', 'Thu Evenings'],
  availableNow: true,
  sessionFormats: ['online'],
  preferredStyle: 'Project critique',
  learningGoals: 'Build confidence with linear algebra',
  ratingAvg: 4.8,
  ratingCount: 19,
  completedSwaps: 19,
  profileComplete: 100,
  createdAt: '2026-01-02T00:00:00Z',
};

const taylor: UserProfile = {
  ...jane,
  id: 'u-taylor',
  username: 'taylor_b',
  displayName: 'Taylor Brooks',
  teachingSkills: [{ name: 'Design: UI Design', category: 'Design', specialization: 'UI Design', level: 'Advanced' }],
  learningSkills: [{ name: 'Technology: Python', category: 'Technology', specialization: 'Python', level: 'Beginner' }],
  availableNow: false,
  distanceKm: 40,
};

test('computeMatchScore identifies strong reciprocal match between John Doe and Jane Doe', () => {
  const match = computeMatchScore(john, jane);
  assert.equal(match.matchStrength, 'strong');
  assert.deepEqual(match.sharedLearningFit, ['Photography: Video Editing']);
  assert.deepEqual(match.reciprocalFit, ['Education: Mathematics']);
  assert.equal(match.availabilityFit, 'overlap');
  assert.ok(match.score >= 85);
});

test('computeMatchScore reports weak match when neither side overlaps', () => {
  const match = computeMatchScore(john, taylor);
  assert.equal(match.matchStrength, 'weak');
  assert.equal(match.sharedLearningFit.length, 0);
  assert.equal(match.reciprocalFit.length, 0);
});

test('filterProfiles filters out self, blocked users, and respects category and availableNow', () => {
  const result = filterProfiles([john, jane, taylor], {
    currentUserId: 'u-john',
    searchQuery: '',
    category: 'Photography',
    availableNowOnly: true,
    formatFilter: 'all',
    locationFilter: 'all',
    blockedUserIds: [],
  });
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'u-jane');

  const blockedResult = filterProfiles([john, jane, taylor], {
    currentUserId: 'u-john',
    searchQuery: '',
    category: 'All Skills',
    availableNowOnly: false,
    formatFilter: 'all',
    locationFilter: 'all',
    blockedUserIds: ['u-jane'],
  });
  assert.equal(blockedResult.some((p) => p.id === 'u-jane'), false);
});

test('computeProfileCompletion scores complete profile accurately', () => {
  assert.equal(computeProfileCompletion(john), 90);
  assert.ok(computeProfileCompletion({ displayName: 'John Doe' }) < 30);
});

test('validateAiMatchJson and validateRoadmapJson safely fall back on invalid input', () => {
  const fallbackMatch = computeMatchScore(john, jane);
  const safeMatch = validateAiMatchJson(null, fallbackMatch);
  assert.equal(safeMatch.source, 'deterministic');

  const fallbackRoadmap = buildDeterministicRoadmap({
    userId: 'u-john',
    skillName: 'Video Editing',
    currentLevel: 'Beginner',
    targetGoal: 'Cut a clean tutorial',
    hoursPerWeek: 3,
  });
  const safeRoadmap = validateRoadmapJson({ milestones: [] }, fallbackRoadmap);
  assert.equal(safeRoadmap.source, 'fallback');
  assert.equal(safeRoadmap.milestones.length, 4);
});

test('computeMatchScore credits category-level fit when specializations differ', () => {
  const userA: UserProfile = {
    ...john,
    teachingSkills: [
      { name: 'Design: Figma UI', category: 'Design', specialization: 'Figma UI', level: 'Advanced' },
    ],
    learningSkills: [
      { name: 'Music: Acoustic Guitar', category: 'Music', specialization: 'Acoustic Guitar', level: 'Beginner' },
    ],
  };
  const userB: UserProfile = {
    ...jane,
    teachingSkills: [
      { name: 'Music: Classical Piano', category: 'Music', specialization: 'Classical Piano', level: 'Advanced' },
    ],
    learningSkills: [
      { name: 'Design: Brand Identity', category: 'Design', specialization: 'Brand Identity', level: 'Beginner' },
    ],
  };

  const match = computeMatchScore(userA, userB);
  assert.equal(match.matchStrength, 'strong');
  assert.ok(match.score >= 60);
});


export type ProficiencyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type SessionFormat = 'online' | 'in-person';

export type LocationVisibility = 'city' | 'region' | 'hidden';

export type EditableSkillCategory =
  | 'Technology'
  | 'Design'
  | 'Education'
  | 'Music'
  | 'Languages'
  | 'Business'
  | 'Marketing'
  | 'Arts & Crafts'
  | 'Sports & Fitness'
  | 'Cooking'
  | 'Photography'
  | 'Writing'
  | 'Personal Development'
  | 'Finance'
  | 'Other';

export type SkillCategory = 'All Skills' | EditableSkillCategory;

export interface SkillItem {
  name: string;
  category: EditableSkillCategory | (string & {});
  level: ProficiencyLevel;
  specialization?: string;
}

export type PresenceState = 'online' | 'recently_seen' | 'offline';

export interface UserProfile {
  id: string;
  authUserId?: string;
  username: string;
  displayName: string;
  email?: string;
  emailVerified?: boolean;
  photoURL: string;
  bio: string;
  languages: string[];
  locationLabel: string;
  locationVisibility: LocationVisibility;
  distanceKm?: number;
  teachingSkills: SkillItem[];
  learningSkills: SkillItem[];
  availability: string[];
  availableNow: boolean;
  sessionFormats: SessionFormat[];
  preferredStyle: string;
  learningGoals: string;
  ratingAvg: number;
  ratingCount: number;
  completedSwaps: number;
  profileComplete: number;
  isDemo?: boolean;
  lastSeenAt?: string;
  createdAt: string;
}

export interface MatchExplanation {
  score: number;
  matchStrength: 'strong' | 'possible' | 'weak';
  sharedLearningFit: string[];
  reciprocalFit: string[];
  availabilityFit: 'overlap' | 'unknown' | 'mismatch';
  availabilityOverlap: string[];
  sharedLanguages: string[];
  sharedFormats: SessionFormat[];
  reasons: string[];
  questionsToConfirm: string[];
  source: 'ai' | 'deterministic';
}

export type TradeStatus =
  | 'pending'
  | 'countered'
  | 'accepted'
  | 'declined'
  | 'completed'
  | 'cancelled';

export interface Trade {
  id: string;
  requesterId: string;
  recipientId: string;
  requesterTeachSkill: string;
  requesterLearnSkill: string;
  recipientTeachSkill: string;
  recipientLearnSkill: string;
  goal: string;
  sessionCount: number;
  sessionMinutes: 30 | 45 | 60;
  format: SessionFormat;
  status: TradeStatus;
  completedSessions: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Conversation {
  id: string;
  tradeId: string;
  participantIds: string[];
  lastMessage: string;
  lastMessageAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  messageType: 'text' | 'session_proposal' | 'status_update';
  sessionId?: string;
  readBy: string[];
  createdAt: string;
}

export type SessionStatus = 'proposed' | 'confirmed' | 'completed' | 'cancelled';

export interface Session {
  id: string;
  tradeId: string;
  participantIds: string[];
  proposedBy: string;
  startAt: string;
  timezone: string;
  durationMinutes: 30 | 45 | 60;
  status: SessionStatus;
  meetingMode: SessionFormat;
  notes: string;
  createdAt: string;
}

export interface Review {
  id: string;
  tradeId: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  clarity: number;
  reliability: number;
  comment: string;
  goalsAchieved: boolean;
  createdAt: string;
}

export interface RoadmapMilestone {
  id: string;
  week: number;
  title: string;
  tasks: { id: string; label: string; done: boolean }[];
  successCheck: string;
  notes: string;
  completed: boolean;
}

export interface Roadmap {
  id: string;
  userId: string;
  tradeId?: string;
  skillName: string;
  currentLevel: ProficiencyLevel;
  targetGoal: string;
  hoursPerWeek: number;
  title: string;
  durationWeeks: number;
  milestones: RoadmapMilestone[];
  firstSessionPlan: string[];
  disclaimer: string;
  source: 'ai' | 'fallback';
  createdAt: string;
  updatedAt: string;
}

export interface CommunityChallenge {
  id: string;
  title: string;
  description: string;
  skillTags: string[];
  startAt: string;
  endAt: string;
  badgeName: string;
  active: boolean;
}

export interface ChallengeEntry {
  id: string;
  challengeId: string;
  userId: string;
  submissionText: string;
  proofNotes?: string;
  status: 'submitted' | 'verified';
  createdAt: string;
}

export interface SafetyReport {
  id: string;
  reporterId: string;
  reportedUserId: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAt: string;
}

export type NotificationKind =
  | 'trade_request'
  | 'trade_accepted'
  | 'trade_countered'
  | 'trade_declined'
  | 'trade_completed'
  | 'trade_cancelled'
  | 'message'
  | 'session_proposed'
  | 'session_confirmed'
  | 'session_completed'
  | 'session_cancelled'
  | 'review';

export interface ActivityNotification {
  id: string;
  userId: string;
  actorId?: string;
  type: NotificationKind;
  title: string;
  body: string;
  entityId?: string;
  read: boolean;
  createdAt: string;
}

export type AppView =
  | 'discover'
  | 'trades'
  | 'messages'
  | 'schedule'
  | 'roadmap'
  | 'bookmarks'
  | 'challenges'
  | 'profile'
  | 'settings';

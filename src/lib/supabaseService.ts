import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  ChallengeEntry,
  ChatMessage,
  Conversation,
  Review,
  Roadmap,
  SafetyReport,
  Session,
  Trade,
  UserProfile,
} from '../types/skillswap';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseClientConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let schemaReadyFlag = false;
export function setSupabaseSchemaReady(ready: boolean) {
  schemaReadyFlag = ready;
}

let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(requireSchema = false): SupabaseClient | null {
  if (!isSupabaseClientConfigured) return null;
  if (requireSchema && !schemaReadyFlag) return null;
  if (!clientInstance) {
    clientInstance = createClient(supabaseUrl, supabaseAnonKey);
  }
  return clientInstance;
}

async function getAuthenticatedWriteClient(): Promise<SupabaseClient | null> {
  const sb = getSupabaseClient(true);
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    if (!data.session) return null;
    return sb;
  } catch {
    return null;
  }
}

function mapProfileRow(row: Record<string, unknown>): UserProfile {
  return {
    id: String(row.id),
    authUserId: row.auth_user_id ? String(row.auth_user_id) : undefined,
    displayName: String(row.display_name ?? ''),
    email: String(row.email ?? ''),
    emailVerified: Boolean(row.email_verified),
    photoURL: String(row.photo_url ?? ''),
    bio: String(row.bio ?? ''),
    languages: Array.isArray(row.languages) ? (row.languages as string[]) : [],
    locationLabel: String(row.location_label ?? ''),
    locationVisibility:
      (row.location_visibility as UserProfile['locationVisibility']) ?? 'city',
    distanceKm: typeof row.distance_km === 'number' ? row.distance_km : undefined,
    teachingSkills: Array.isArray(row.teaching_skills)
      ? (row.teaching_skills as UserProfile['teachingSkills'])
      : [],
    learningSkills: Array.isArray(row.learning_skills)
      ? (row.learning_skills as UserProfile['learningSkills'])
      : [],
    availability: Array.isArray(row.availability) ? (row.availability as string[]) : [],
    availableNow: Boolean(row.available_now),
    sessionFormats: Array.isArray(row.session_formats)
      ? (row.session_formats as UserProfile['sessionFormats'])
      : ['online'],
    preferredStyle: String(row.preferred_style ?? ''),
    learningGoals: String(row.learning_goals ?? ''),
    ratingAvg: Number(row.rating_avg ?? 0),
    ratingCount: Number(row.rating_count ?? 0),
    completedSwaps: Number(row.completed_swaps ?? 0),
    profileComplete: Number(row.profile_complete ?? 0),
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function fetchSupabaseProfiles(): Promise<UserProfile[] | null> {
  const sb = getSupabaseClient(true);
  if (!sb) return null;
  const { data, error } = await sb
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: true });
  if (error || !data) return null;
  return data.map((row) => mapProfileRow(row as Record<string, unknown>));
}

export async function upsertSupabaseProfile(profile: UserProfile): Promise<{ error?: string }> {
  const sb = await getAuthenticatedWriteClient();
  if (!sb) return {};
  const { error } = await sb.from('profiles').upsert({
    id: profile.id,
    auth_user_id: profile.authUserId ?? null,
    display_name: profile.displayName,
    email: profile.email,
    email_verified: profile.emailVerified,
    photo_url: profile.photoURL,
    bio: profile.bio,
    languages: profile.languages,
    location_label: profile.locationLabel,
    location_visibility: profile.locationVisibility,
    distance_km: profile.distanceKm ?? null,
    teaching_skills: profile.teachingSkills,
    learning_skills: profile.learningSkills,
    availability: profile.availability,
    available_now: profile.availableNow,
    session_formats: profile.sessionFormats,
    preferred_style: profile.preferredStyle,
    learning_goals: profile.learningGoals,
    rating_avg: profile.ratingAvg,
    rating_count: profile.ratingCount,
    completed_swaps: profile.completedSwaps,
    profile_complete: profile.profileComplete,
    is_demo: Boolean(profile.isDemo),
    updated_at: new Date().toISOString(),
  });
  return error ? { error: error.message } : {};
}

export async function saveSupabaseTrade(trade: Trade): Promise<{ error?: string }> {
  const sb = await getAuthenticatedWriteClient();
  if (!sb) return {};
  const { error } = await sb.from('trades').upsert({
    id: trade.id,
    requester_id: trade.requesterId,
    recipient_id: trade.recipientId,
    requester_teach_skill: trade.requesterTeachSkill,
    requester_learn_skill: trade.requesterLearnSkill,
    recipient_teach_skill: trade.recipientTeachSkill,
    recipient_learn_skill: trade.recipientLearnSkill,
    goal: trade.goal,
    session_count: trade.sessionCount,
    session_minutes: trade.sessionMinutes,
    format: trade.format,
    status: trade.status,
    completed_sessions: trade.completedSessions,
    notes: trade.notes,
    updated_at: trade.updatedAt,
  });
  return error ? { error: error.message } : {};
}

export async function saveSupabaseConversation(conv: Conversation): Promise<void> {
  const sb = await getAuthenticatedWriteClient();
  if (!sb) return;
  await sb.from('conversations').upsert({
    id: conv.id,
    trade_id: conv.tradeId,
    participant_ids: conv.participantIds,
    last_message: conv.lastMessage,
    last_message_at: conv.lastMessageAt,
  });
}

export async function insertSupabaseMessage(msg: ChatMessage): Promise<void> {
  const sb = await getAuthenticatedWriteClient();
  if (!sb) return;
  await sb.from('messages').insert({
    id: msg.id,
    conversation_id: msg.conversationId,
    sender_id: msg.senderId,
    text: msg.text,
    message_type: msg.messageType,
    session_id: msg.sessionId ?? null,
    read_by: msg.readBy,
    created_at: msg.createdAt,
  });
}

export async function saveSupabaseSession(session: Session): Promise<void> {
  const sb = await getAuthenticatedWriteClient();
  if (!sb) return;
  await sb.from('sessions').upsert({
    id: session.id,
    trade_id: session.tradeId,
    participant_ids: session.participantIds,
    proposed_by: session.proposedBy,
    start_at: session.startAt,
    timezone: session.timezone,
    duration_minutes: session.durationMinutes,
    status: session.status,
    meeting_mode: session.meetingMode,
    notes: session.notes,
  });
}

export async function insertSupabaseReview(review: Review): Promise<{ error?: string }> {
  const sb = await getAuthenticatedWriteClient();
  if (!sb) return {};
  const { error } = await sb.from('reviews').insert({
    id: review.id,
    trade_id: review.tradeId,
    reviewer_id: review.reviewerId,
    reviewee_id: review.revieweeId,
    rating: review.rating,
    clarity: review.clarity,
    reliability: review.reliability,
    comment: review.comment,
    goals_achieved: review.goalsAchieved,
  });
  return error ? { error: error.message } : {};
}

export async function saveSupabaseRoadmap(roadmap: Roadmap): Promise<void> {
  const sb = await getAuthenticatedWriteClient();
  if (!sb) return;
  await sb.from('roadmaps').upsert({
    id: roadmap.id,
    user_id: roadmap.userId,
    trade_id: roadmap.tradeId ?? null,
    skill_name: roadmap.skillName,
    current_level: roadmap.currentLevel,
    target_goal: roadmap.targetGoal,
    hours_per_week: roadmap.hoursPerWeek,
    title: roadmap.title,
    duration_weeks: roadmap.durationWeeks,
    milestones: roadmap.milestones,
    first_session_plan: roadmap.firstSessionPlan,
    disclaimer: roadmap.disclaimer,
    updated_at: roadmap.updatedAt,
  });
}

export async function toggleSupabaseBookmark(
  userId: string,
  targetUserId: string,
  isBookmarked: boolean
): Promise<void> {
  const sb = await getAuthenticatedWriteClient();
  if (!sb) return;
  if (isBookmarked) {
    await sb
      .from('bookmarks')
      .upsert(
        { user_id: userId, target_user_id: targetUserId },
        { onConflict: 'user_id,target_user_id' }
      );
  } else {
    await sb
      .from('bookmarks')
      .delete()
      .eq('user_id', userId)
      .eq('target_user_id', targetUserId);
  }
}

export async function insertSupabaseChallenge(challenge: {
  id: string;
  title: string;
  description: string;
  skillTags: string[];
  startAt: string;
  endAt: string;
  badgeName: string;
  active: boolean;
}): Promise<void> {
  const sb = await getAuthenticatedWriteClient();
  if (!sb) return;
  await sb.from('challenges').insert({
    id: challenge.id,
    title: challenge.title,
    description: challenge.description,
    skill_tags: challenge.skillTags,
    start_at: challenge.startAt,
    end_at: challenge.endAt,
    badge_name: challenge.badgeName,
    active: challenge.active,
  });
}

export async function insertSupabaseChallengeEntry(entry: ChallengeEntry): Promise<void> {
  const sb = await getAuthenticatedWriteClient();
  if (!sb) return;
  await sb.from('challenge_entries').upsert(
    {
      id: entry.id,
      challenge_id: entry.challengeId,
      user_id: entry.userId,
      submission_text: entry.submissionText,
      proof_url: entry.proofNotes ?? null,
      status: entry.status,
    },
    { onConflict: 'challenge_id,user_id' }
  );
}

export async function insertSupabaseReport(report: SafetyReport): Promise<void> {
  const sb = await getAuthenticatedWriteClient();
  if (!sb) return;
  await sb.from('reports').insert({
    id: report.id,
    reporter_id: report.reporterId,
    reported_user_id: report.reportedUserId,
    reason: report.reason,
    details: report.details,
    status: report.status,
  });
}

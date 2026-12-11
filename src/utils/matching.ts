import type {
  MatchExplanation,
  ProficiencyLevel,
  Roadmap,
  RoadmapMilestone,
  SessionFormat,
  SkillCategory,
  UserProfile,
} from '../types/skillswap';

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function computeProfileCompletion(profile: Partial<UserProfile>): number {
  let score = 0;
  if (profile.displayName && profile.displayName.trim().length >= 2) score += 15;
  if (profile.photoURL && profile.photoURL.trim().length > 0) score += 10;
  if (profile.bio && profile.bio.trim().length >= 20) score += 15;
  if (profile.languages && profile.languages.length > 0) score += 10;
  if (profile.teachingSkills && profile.teachingSkills.length > 0) score += 20;
  if (profile.learningSkills && profile.learningSkills.length > 0) score += 15;
  if (profile.availability && profile.availability.length > 0) score += 10;
  if (profile.sessionFormats && profile.sessionFormats.length > 0) score += 5;
  return Math.min(100, score);
}

export function computeMatchScore(
  currentUser: UserProfile,
  candidate: UserProfile
): MatchExplanation {
  const myLearn = currentUser.learningSkills;
  const myTeach = currentUser.teachingSkills;
  const theirTeach = candidate.teachingSkills;
  const theirLearn = candidate.learningSkills;

  const skillTextMatch = (a: { name: string; specialization?: string }, b: { name: string; specialization?: string }) => {
    const aText = normalize(a.specialization || a.name);
    const bText = normalize(b.specialization || b.name);
    const aName = normalize(a.name);
    const bName = normalize(b.name);
    return (
      aName === bName ||
      aName.includes(bName) ||
      bName.includes(aName) ||
      (aText.length > 0 && bText.length > 0 && (aText === bText || aText.includes(bText) || bText.includes(aText)))
    );
  };

  const sharedLearningFit = myLearn
    .filter((wanted) => theirTeach.some((offered) => skillTextMatch(wanted, offered)))
    .map((s) => s.name);

  const reciprocalFit = theirLearn
    .filter((theirWant) => myTeach.some((myOffer) => skillTextMatch(theirWant, myOffer)))
    .map((s) => s.name);

  const categoryLearningFit = myLearn
    .filter(
      (wanted) =>
        !sharedLearningFit.includes(wanted.name) &&
        theirTeach.some((offered) => normalize(offered.category) === normalize(wanted.category))
    )
    .map((s) => s.category);

  const categoryReciprocalFit = theirLearn
    .filter(
      (theirWant) =>
        !reciprocalFit.includes(theirWant.name) &&
        myTeach.some((myOffer) => normalize(myOffer.category) === normalize(theirWant.category))
    )
    .map((s) => s.category);

  const availabilityOverlap = currentUser.availability.filter((slot) =>
    candidate.availability.some((cSlot) => normalize(cSlot) === normalize(slot))
  );

  const sharedLanguages = currentUser.languages.filter((lang) =>
    candidate.languages.some((cLang) => normalize(cLang) === normalize(lang))
  );

  const sharedFormats = currentUser.sessionFormats.filter((fmt) =>
    candidate.sessionFormats.includes(fmt)
  ) as SessionFormat[];

  const hasLearningFit = sharedLearningFit.length > 0 || categoryLearningFit.length > 0;
  const hasReciprocalFit = reciprocalFit.length > 0 || categoryReciprocalFit.length > 0;

  let score = 0;
  score += sharedLearningFit.length * 35 + categoryLearningFit.length * 22;
  score += reciprocalFit.length * 35 + categoryReciprocalFit.length * 22;
  if (sharedLearningFit.length > 0 && reciprocalFit.length > 0) {
    score += 15; // Mutual two-way synergy bonus
  } else if (hasLearningFit && hasReciprocalFit) {
    score += 10; // Mutual two-way category synergy bonus
  }
  score += Math.min(10, availabilityOverlap.length * 5);
  score += Math.min(5, sharedLanguages.length * 5);
  score += sharedFormats.length > 0 ? 5 : 0;
  if (candidate.ratingAvg > 0) {
    score += Math.round((candidate.ratingAvg / 5) * 5);
  }

  let matchStrength: MatchExplanation['matchStrength'] = 'weak';
  if (hasLearningFit && hasReciprocalFit) {
    matchStrength = 'strong';
  } else if (hasLearningFit || hasReciprocalFit) {
    matchStrength = 'possible';
  }

  const partnerFirstName = (candidate.displayName || candidate.username || 'Partner').split(' ')[0];
  const learnSummary = [...sharedLearningFit, ...categoryLearningFit];
  const teachSummary = [...reciprocalFit, ...categoryReciprocalFit];

  const reasons: string[] = [];
  if (hasLearningFit && hasReciprocalFit) {
    reasons.push(
      `Reciprocal match: you can teach ${teachSummary[0]}, and ${partnerFirstName} teaches ${learnSummary[0]} which you want to learn.`
    );
  } else if (hasLearningFit) {
    reasons.push(
      `${partnerFirstName} teaches ${learnSummary.join(', ')}, though they have not listed your current teaching skills yet.`
    );
  } else if (hasReciprocalFit) {
    reasons.push(
      `${partnerFirstName} wants to learn ${teachSummary.join(', ')}; mutual teaching fit is missing.`
    );
  } else {
    reasons.push('No direct teach/learn skill overlap yet — explore if you want to propose a custom topic.');
  }

  if (availabilityOverlap.length > 0) {
    reasons.push(`Shared availability: ${availabilityOverlap.slice(0, 2).join(', ')}.`);
  }
  if (sharedLanguages.length > 0) {
    reasons.push(`Common language: ${sharedLanguages.join(', ')}.`);
  }
  if (sharedFormats.length > 0) {
    reasons.push(`Both prefer ${sharedFormats.join(' / ')} sessions.`);
  }

  const questionsToConfirm: string[] = [
    'Confirm a focused 30–60 minute goal for your first session.',
  ];
  if (availabilityOverlap.length === 0) {
    questionsToConfirm.push('Align on a timezone and weekly time slot that works for both.');
  }
  if (reciprocalFit.length === 0) {
    questionsToConfirm.push('Ask whether they would be interested in learning one of your offered skills.');
  }

  const availabilityFit: MatchExplanation['availabilityFit'] =
    currentUser.availability.length === 0 || candidate.availability.length === 0
      ? 'unknown'
      : availabilityOverlap.length > 0
      ? 'overlap'
      : 'mismatch';

  return {
    score: Math.min(100, score),
    matchStrength,
    sharedLearningFit,
    reciprocalFit,
    availabilityFit,
    availabilityOverlap,
    sharedLanguages,
    sharedFormats,
    reasons,
    questionsToConfirm,
    source: 'deterministic',
  };
}

export interface ProfileFilterOptions {
  currentUserId: string;
  searchQuery: string;
  category: SkillCategory;
  availableNowOnly: boolean;
  formatFilter: 'all' | SessionFormat;
  locationFilter: 'all' | 'nearby' | 'remote';
  blockedUserIds: string[];
}

export function filterProfiles(
  profiles: UserProfile[],
  opts: ProfileFilterOptions
): UserProfile[] {
  const q = normalize(opts.searchQuery);
  return profiles.filter((p) => {
    if (p.id === opts.currentUserId) return false;
    if (opts.blockedUserIds.includes(p.id)) return false;

    if (opts.availableNowOnly && !p.availableNow) return false;

    if (opts.formatFilter !== 'all' && !p.sessionFormats.includes(opts.formatFilter)) {
      return false;
    }

    if (opts.locationFilter === 'nearby') {
      if (p.locationVisibility === 'hidden' || (p.distanceKm ?? 999) > 25) {
        return false;
      }
    } else if (opts.locationFilter === 'remote') {
      if (!p.sessionFormats.includes('online')) return false;
    }

    if (opts.category !== 'All Skills') {
      const cat = normalize(opts.category);
      const hasCat =
        p.teachingSkills.some((s) => normalize(s.category) === cat || normalize(s.name).includes(cat)) ||
        p.learningSkills.some((s) => normalize(s.category) === cat || normalize(s.name).includes(cat));
      if (!hasCat) return false;
    }

    if (q.length > 0) {
      const haystack = [
        p.displayName,
        p.bio,
        p.locationLabel,
        ...p.languages,
        ...p.teachingSkills.map((s) => `${s.name} ${s.category}`),
        ...p.learningSkills.map((s) => `${s.name} ${s.category}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export function validateAiMatchJson(
  raw: unknown,
  fallback: MatchExplanation
): MatchExplanation {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const validStrength =
    obj.matchStrength === 'strong' ||
    obj.matchStrength === 'possible' ||
    obj.matchStrength === 'weak'
      ? obj.matchStrength
      : fallback.matchStrength;

  const validAvail =
    obj.availabilityFit === 'overlap' ||
    obj.availabilityFit === 'unknown' ||
    obj.availabilityFit === 'mismatch'
      ? obj.availabilityFit
      : fallback.availabilityFit;

  const strArray = (val: unknown, fb: string[]): string[] =>
    Array.isArray(val) && val.every((item) => typeof item === 'string') && val.length > 0
      ? val
      : fb;

  return {
    ...fallback,
    matchStrength: validStrength,
    sharedLearningFit: strArray(obj.sharedLearningFit, fallback.sharedLearningFit),
    reciprocalFit: strArray(obj.reciprocalFit, fallback.reciprocalFit),
    availabilityFit: validAvail,
    reasons: strArray(obj.reasons, fallback.reasons),
    questionsToConfirm: strArray(obj.questionsToConfirm, fallback.questionsToConfirm),
    source: 'ai',
  };
}

export function buildDeterministicRoadmap(params: {
  userId: string;
  tradeId?: string;
  skillName: string;
  currentLevel: ProficiencyLevel;
  targetGoal: string;
  hoursPerWeek: number;
}): Roadmap {
  const now = new Date().toISOString();
  const skill = params.skillName.trim() || 'Skill';
  const goal = params.targetGoal.trim() || `Build practical confidence in ${skill}`;

  const milestones: RoadmapMilestone[] = [
    {
      id: 'ms-1',
      week: 1,
      title: `Core foundations & workspace setup for ${skill}`,
      tasks: [
        { id: 'ms-1-t1', label: `Review essential ${skill} concepts at ${params.currentLevel} level`, done: false },
        { id: 'ms-1-t2', label: 'Complete a 20-minute guided warm-up exercise with your partner', done: false },
      ],
      successCheck: `Explain the core workflow of ${skill} in your own words`,
      notes: '',
      completed: false,
    },
    {
      id: 'ms-2',
      week: 2,
      title: 'Guided practice on a small real sample',
      tasks: [
        { id: 'ms-2-t1', label: `Build a compact 45-minute mini-project in ${skill}`, done: false },
        { id: 'ms-2-t2', label: 'List 3 specific questions to review in Session 2', done: false },
      ],
      successCheck: 'Finish one small end-to-end sample without skipping steps',
      notes: '',
      completed: false,
    },
    {
      id: 'ms-3',
      week: 3,
      title: 'Feedback loop & fixing common mistakes',
      tasks: [
        { id: 'ms-3-t1', label: 'Walk through your work live and get direct peer critique', done: false },
        { id: 'ms-3-t2', label: 'Apply two concrete refinements from partner feedback', done: false },
      ],
      successCheck: 'Spot and fix 2 common errors independently',
      notes: '',
      completed: false,
    },
    {
      id: 'ms-4',
      week: 4,
      title: `Milestone showcase toward: ${goal}`,
      tasks: [
        { id: 'ms-4-t1', label: 'Present your finished deliverable during your wrap-up session', done: false },
        { id: 'ms-4-t2', label: 'Document next practice habits for continued growth', done: false },
      ],
      successCheck: `Achieve target outcome: ${goal}`,
      notes: '',
      completed: false,
    },
  ];

  return {
    id:
      typeof globalThis.crypto?.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : '00000000-0000-4000-8000-000000000099',
    userId: params.userId,
    tradeId: params.tradeId,
    skillName: skill,
    currentLevel: params.currentLevel,
    targetGoal: goal,
    hoursPerWeek: params.hoursPerWeek,
    title: `4-Week ${skill} Exchange Roadmap`,
    durationWeeks: 4,
    milestones,
    firstSessionPlan: [
      `Spend 10 minutes aligning on your ${params.currentLevel} starting point and ${goal}.`,
      `Work through one practical ${skill} exercise together for 25 minutes.`,
      'Wrap up with 10 minutes to pick next week’s practice task.',
    ],
    disclaimer: 'Adapt this plan with your learning partner.',
    source: 'fallback',
    createdAt: now,
    updatedAt: now,
  };
}

export function validateRoadmapJson(
  raw: unknown,
  fallback: Roadmap
): Roadmap {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.milestones) || obj.milestones.length < 2) {
    return fallback;
  }

  const parsedMilestones: RoadmapMilestone[] = obj.milestones
    .slice(0, 6)
    .map((m, idx) => {
      const mObj = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
      const rawTasks = Array.isArray(mObj.tasks) ? mObj.tasks : [];
      const tasks = rawTasks
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .slice(0, 5)
        .map((label, tIdx) => ({
          id: `ms-${idx + 1}-t${tIdx + 1}`,
          label,
          done: false,
        }));

      return {
        id: `ms-${idx + 1}`,
        week: typeof mObj.week === 'number' ? mObj.week : idx + 1,
        title: typeof mObj.title === 'string' && mObj.title.trim() ? mObj.title : `Week ${idx + 1} Milestone`,
        tasks: tasks.length > 0 ? tasks : [{ id: `ms-${idx + 1}-t1`, label: 'Complete weekly practice exercise', done: false }],
        successCheck:
          typeof mObj.successCheck === 'string' && mObj.successCheck.trim()
            ? mObj.successCheck
            : 'Verify skill progress with your exchange partner',
        notes: '',
        completed: false,
      };
    });

  const firstSessionPlan = Array.isArray(obj.firstSessionPlan)
    ? obj.firstSessionPlan.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    : fallback.firstSessionPlan;

  return {
    ...fallback,
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title : fallback.title,
    durationWeeks: typeof obj.durationWeeks === 'number' ? obj.durationWeeks : parsedMilestones.length,
    milestones: parsedMilestones,
    firstSessionPlan: firstSessionPlan.length > 0 ? firstSessionPlan : fallback.firstSessionPlan,
    disclaimer:
      typeof obj.disclaimer === 'string' && obj.disclaimer.trim()
        ? obj.disclaimer
        : 'Adapt this plan with your learning partner.',
    source: 'ai',
  };
}

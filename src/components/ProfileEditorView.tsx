import {
  BookOpen,
  CalendarClock,
  Camera,
  Check,
  Clock,
  Crop,
  Download,
  HelpCircle,
  Moon,
  Plus,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  Upload,
  UserCircle,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { EDITABLE_SKILL_CATEGORIES } from '../data/seedData';
import type {
  EditableSkillCategory,
  LocationVisibility,
  ProficiencyLevel,
  SessionFormat,
  SkillItem,
  UserProfile,
} from '../types/skillswap';
import { sanitizePhotoUrl } from '../utils/activityHelpers';
import {
  ALL_STANDARD_SLOTS,
  AVAILABILITY_PRESETS,
  TIME_BLOCKS,
  WEEK_DAYS,
  applyAvailabilityPreset,
  formatAvailabilitySlot,
  isPresetActive,
  toggleAvailabilitySlot,
} from '../utils/availability';
import { computeProfileCompletion } from '../utils/matching';
import { formatSkillDisplayName, type PresenceStatusInfo } from '../utils/presence';
import {
  addUniqueLanguage,
  dedupeLanguages,
  removeLanguageEntry,
} from '../utils/profileFields';
import { Avatar } from './Avatar';
import { ImageCropModal } from './ImageCropModal';

interface ProfileEditorViewProps {
  activeUser: UserProfile;
  presence: PresenceStatusInfo;
  onSave: (profile: UserProfile) => void;
  onOpenHowItWorks?: () => void;
  showInstallOption?: boolean;
  isInstallable?: boolean;
  isIOS?: boolean;
  onInstallApp?: () => void;
}

const CATEGORY_HINTS: Record<EditableSkillCategory, string> = {
  Technology: 'e.g., React, Python, Cloud Architecture, AI Tools',
  Design: 'e.g., UI/UX Figma, Branding, Poster Layout',
  Education: 'e.g., Calculus, Exam Prep, Study Coaching',
  Music: 'e.g., Acoustic Guitar, Piano Chords, Vocals',
  Languages: 'e.g., Conversational Spanish, Business English, Hindi',
  Business: 'e.g., Startup Strategy, Product Management, Operations',
  Marketing: 'e.g., Social Media Growth, SEO, Copywriting',
  'Arts & Crafts': 'e.g., Watercolor, Sketching, Pottery, Origami',
  'Sports & Fitness': 'e.g., Yoga, Strength Training, Badminton',
  Cooking: 'e.g., Baking, Indian Curries, Meal Prep',
  Photography: 'e.g., Portrait Lighting, Lightroom, Video Editing',
  Writing: 'e.g., Storytelling, Technical Docs, Blogging',
  'Personal Development': 'e.g., Public Speaking, Time Management, Mindfulness',
  Finance: 'e.g., Personal Budgeting, Excel Modeling, Investing Basics',
  Other: 'e.g., Chess Strategy, Gardening, DIY Repairs',
};

type ProfileEditorTab = 'personal' | 'skills' | 'availability' | 'preferences';

const PROFILE_EDITOR_TABS: {
  id: ProfileEditorTab;
  label: string;
  icon: typeof UserCircle;
}[] = [
  { id: 'personal', label: 'Personal Info', icon: UserCircle },
  { id: 'skills', label: 'Skills', icon: BookOpen },
  { id: 'availability', label: 'Weekly Availability', icon: CalendarClock },
  { id: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
];

export function ProfileEditorView({
  activeUser,
  presence,
  onSave,
  onOpenHowItWorks,
  showInstallOption,
  isInstallable,
  isIOS,
  onInstallApp,
}: ProfileEditorViewProps) {
  const [activeTab, setActiveTab] = useState<ProfileEditorTab>('personal');
  const [form, setForm] = useState<UserProfile>(() => ({
    ...activeUser,
    languages: dedupeLanguages(activeUser.languages),
  }));
  const [newTeachName, setNewTeachName] = useState('');
  const [newTeachCategory, setNewTeachCategory] =
    useState<EditableSkillCategory>('Technology');
  const [newTeachLevel, setNewTeachLevel] = useState<ProficiencyLevel>('Intermediate');

  const [newLearnName, setNewLearnName] = useState('');
  const [newLearnCategory, setNewLearnCategory] =
    useState<EditableSkillCategory>('Design');
  const [newLearnLevel, setNewLearnLevel] = useState<ProficiencyLevel>('Beginner');

  const [languageDraft, setLanguageDraft] = useState('');
  const [languageError, setLanguageError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoUrlDraft, setPhotoUrlDraft] = useState(activeUser.photoURL || '');
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [aiBioLoading, setAiBioLoading] = useState(false);
  const [aiBioError, setAiBioError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setForm({
      ...activeUser,
      languages: dedupeLanguages(activeUser.languages),
    });
    setPhotoUrlDraft(
      activeUser.photoURL && !activeUser.photoURL.startsWith('data:image/')
        ? activeUser.photoURL
        : ''
    );
  }, [activeUser]);

  const liveCompletion = computeProfileCompletion(form);

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPhotoError('Please choose an image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setPhotoError('Image file must be under 8 MB.');
      return;
    }

    try {
      const rawDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read image'));
        reader.onload = () => {
          const result = String(reader.result || '');
          if (!result.startsWith('data:image/')) {
            reject(new Error('Unsupported image format'));
            return;
          }
          resolve(result);
        };
        reader.readAsDataURL(file);
      });

      setCropSource(rawDataUrl);
    } catch {
      setPhotoError('Could not process that image. Please try a JPG or PNG file.');
    }
  };

  const applyPhotoUrl = () => {
    setPhotoError(null);
    const trimmed = photoUrlDraft.trim();
    if (!trimmed) {
      setForm((prev) => ({ ...prev, photoURL: '' }));
      return;
    }
    const safe = sanitizePhotoUrl(trimmed);
    if (!safe) {
      setPhotoError('Please enter a valid http:// or https:// image URL.');
      return;
    }
    setForm((prev) => ({ ...prev, photoURL: safe }));
  };

  const addTeachSkill = () => {
    const cleanSpec = newTeachName.trim();
    const formattedName = formatSkillDisplayName(newTeachCategory, cleanSpec);
    if (
      form.teachingSkills.some(
        (s) => s.name.toLowerCase() === formattedName.toLowerCase()
      )
    ) {
      return;
    }
    const item: SkillItem = {
      name: formattedName,
      category: newTeachCategory,
      specialization: cleanSpec || undefined,
      level: newTeachLevel,
    };
    setForm((prev) => ({
      ...prev,
      teachingSkills: [...prev.teachingSkills, item],
    }));
    setNewTeachName('');
  };

  const addLearnSkill = () => {
    const cleanSpec = newLearnName.trim();
    const formattedName = formatSkillDisplayName(newLearnCategory, cleanSpec);
    if (
      form.learningSkills.some(
        (s) => s.name.toLowerCase() === formattedName.toLowerCase()
      )
    ) {
      return;
    }
    const item: SkillItem = {
      name: formattedName,
      category: newLearnCategory,
      specialization: cleanSpec || undefined,
      level: newLearnLevel,
    };
    setForm((prev) => ({
      ...prev,
      learningSkills: [...prev.learningSkills, item],
    }));
    setNewLearnName('');
  };

  const toggleAvailability = (slot: string) => {
    setForm((prev) => ({
      ...prev,
      availability: toggleAvailabilitySlot(prev.availability, slot),
    }));
  };

  const toggleFormat = (fmt: SessionFormat) => {
    setForm((prev) => {
      const exists = prev.sessionFormats.includes(fmt);
      const next = exists
        ? prev.sessionFormats.filter((f) => f !== fmt)
        : [...prev.sessionFormats, fmt];
      return { ...prev, sessionFormats: next.length > 0 ? next : [fmt] };
    });
  };

  const addLanguage = () => {
    setLanguageError(null);
    const result = addUniqueLanguage(form.languages, languageDraft);
    if (result.duplicate) {
      setLanguageError(`"${languageDraft.trim()}" is already in your languages.`);
      return;
    }
    if (!result.added) return;
    setForm((prev) => ({ ...prev, languages: result.languages }));
    setLanguageDraft('');
  };

  const removeLanguage = (lang: string) => {
    setLanguageError(null);
    setForm((prev) => ({
      ...prev,
      languages: removeLanguageEntry(prev.languages, lang),
    }));
  };

  const handleAiPolishBio = async () => {
    setAiBioLoading(true);
    setAiBioError(null);
    try {
      const resp = await fetch('/api/ai/bio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileDetails: {
            displayName: form.displayName,
            teachingSkills: form.teachingSkills.map((s) => `${s.name} (${s.level})`),
            learningSkills: form.learningSkills.map((s) => s.name),
            preferredStyle: form.preferredStyle,
            learningGoals: form.learningGoals,
          },
        }),
      });
      if (!resp.ok) throw new Error('AI bio service unavailable');
      const json = (await resp.json()) as { bio?: string };
      if (json.bio) {
        setForm((prev) => ({ ...prev, bio: json.bio! }));
      }
    } catch {
      setAiBioError('AI bio rewrite unavailable right now — you can edit your bio directly.');
    } finally {
      setAiBioLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(form);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-white">Your Skill Profile</h1>
            {onOpenHowItWorks && (
              <button
                type="button"
                onClick={onOpenHowItWorks}
                data-testid="profile-how-it-works-btn"
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded-full border border-violet-500/35 bg-violet-600/15 px-3 text-xs font-semibold text-violet-200 hover:bg-violet-600/25 transition-colors"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>How to Use Site</span>
              </button>
            )}
          </div>
          <p className="text-sm text-slate-400">
            Keep your teaching and learning skills updated for stronger reciprocal matches.
          </p>
        </div>

        {liveCompletion < 100 && (
          <div
            data-testid="profile-completion-card"
            className="rounded-2xl border border-white/10 bg-[#121833] px-4 py-3 min-w-[220px]"
          >
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-300 font-medium">Profile completeness</span>
              <span className="font-semibold text-violet-300 tabular-nums">{liveCompletion}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-600 to-emerald-400 transition-all"
                style={{ width: `${liveCompletion}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Profile Section Tabs */}
      <div
        role="tablist"
        aria-label="Edit profile sections"
        data-testid="profile-editor-tablist"
        className="flex w-full overflow-x-auto gap-1.5 rounded-2xl border border-white/10 bg-[#121833] p-1.5"
      >
        {PROFILE_EDITOR_TABS.map((item) => {
          const Icon = item.icon;
          const isSelected = activeTab === item.id;
          const badge =
            item.id === 'skills'
              ? form.teachingSkills.length + form.learningSkills.length
              : item.id === 'availability'
              ? form.availability.length
              : item.id === 'preferences'
              ? form.languages.length
              : null;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-testid={`profile-tab-${item.id}`}
              onClick={() => setActiveTab(item.id)}
              className={`inline-flex min-h-[40px] flex-1 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-all ${
                isSelected
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
              {badge !== null && badge > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums leading-none ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-white/[0.07] text-slate-300'
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Basic Info & Profile Picture */}
      {activeTab === 'personal' && (
      <section
        role="tabpanel"
        aria-label="Personal Info"
        data-testid="profile-panel-personal"
        className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b border-white/[0.06]">
          <div className="relative self-start">
            <Avatar
              name={form.displayName || form.username || 'Member'}
              src={form.photoURL}
              size="xl"
              presenceState={presence.state}
              presenceLabel={presence.label}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Change profile picture"
              className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-violet-600 text-white shadow-md hover:bg-violet-500 transition-colors"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <div>
              <p className="text-xs font-semibold text-white">Profile Picture</p>
              <p className="text-[11px] text-slate-400">
                Upload a photo from your device or paste an image URL, then save changes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoFileChange}
                aria-label="Upload profile picture file"
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-600/20 px-3.5 text-xs font-semibold text-violet-200 hover:bg-violet-600/35 transition-colors"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Photo</span>
              </button>

              {form.photoURL && form.photoURL.startsWith('data:image/') && (
                <button
                  type="button"
                  onClick={() => setCropSource(form.photoURL)}
                  data-testid="reopen-crop-btn"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-medium text-slate-200 hover:border-violet-400/50 hover:text-white transition-colors"
                >
                  <Crop className="h-3.5 w-3.5" />
                  <span>Crop</span>
                </button>
              )}

              {form.photoURL && (
                <button
                  type="button"
                  onClick={() => {
                    setForm((p) => ({ ...p, photoURL: '' }));
                    setPhotoUrlDraft('');
                    setPhotoError(null);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-slate-300 hover:text-rose-300 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap gap-2 max-w-md">
              <input
                type="url"
                value={photoUrlDraft}
                onChange={(e) => {
                  setPhotoUrlDraft(e.target.value);
                  if (photoError) setPhotoError(null);
                }}
                placeholder="Or paste image URL (https://...)"
                aria-label="Profile picture URL"
                className="flex-1 min-w-[180px] min-h-[36px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-xs text-white placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={applyPhotoUrl}
                className="min-h-[36px] rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs font-medium text-white hover:bg-white/[0.1] transition-colors"
              >
                Apply URL
              </button>
            </div>
            {photoError && (
              <p role="alert" className="text-xs text-amber-300">
                {photoError}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="prof-name" className="block text-xs text-slate-400 mb-1">
              Display Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={form.displayName}
              onChange={(e) => setForm((p) => ({ ...p, displayName: e.target.value }))}
              placeholder="Your display name"
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white placeholder:text-slate-500"
            />
          </div>
          <div>
            <label htmlFor="prof-location" className="block text-xs text-slate-400 mb-1">
              City / Approximate Area
            </label>
            <input
              id="prof-location"
              type="text"
              value={form.locationLabel}
              onChange={(e) => setForm((p) => ({ ...p, locationLabel: e.target.value }))}
              placeholder="e.g., New York, NY"
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white placeholder:text-slate-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="prof-vis" className="block text-xs text-slate-400 mb-1">
              Location Visibility
            </label>
            <select
              id="prof-vis"
              value={form.locationVisibility}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  locationVisibility: e.target.value as LocationVisibility,
                }))
              }
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white"
            >
              <option value="city">Show city & approximate distance</option>
              <option value="region">Show region only</option>
              <option value="hidden">Hide location (online only)</option>
            </select>
          </div>
          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.availableNow}
                onChange={(e) => setForm((p) => ({ ...p, availableNow: e.target.checked }))}
                className="h-4 w-4 rounded border-white/20 bg-[#090D1E] text-violet-600"
              />
              <span>Show as Available Now in Discover</span>
            </label>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="prof-bio" className="text-xs text-slate-400">
              Short Bio (2–3 sentences)
            </label>
            <button
              type="button"
              onClick={handleAiPolishBio}
              disabled={aiBioLoading}
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-violet-200 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{aiBioLoading ? 'Rewriting...' : 'Polish bio with AI'}</span>
            </button>
          </div>
          <textarea
            id="prof-bio"
            rows={3}
            value={form.bio}
            onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
            placeholder="Write 2–3 sentences about what you can teach and what you want to learn..."
            className="w-full rounded-xl border border-white/10 bg-[#090D1E] p-3 text-sm text-white placeholder:text-slate-500"
          />
          {aiBioError && <p className="mt-1 text-xs text-amber-300">{aiBioError}</p>}
        </div>
      </section>
      )}

      {/* Tab 2: Skills I Can Teach & Skills I Want to Learn */}
      {activeTab === 'skills' && (
      <div
        role="tabpanel"
        aria-label="Skills"
        data-testid="profile-panel-skills"
        className="grid grid-cols-1 md:grid-cols-2 gap-4"
      >
        <section className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">Skills I Can Teach</h2>
            <span className="text-[11px] text-slate-400">{form.teachingSkills.length} added</span>
          </div>
          <ul className="space-y-2">
            {form.teachingSkills.map((skill) => (
              <li
                key={skill.name}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#0D132B] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="text-violet-300 font-semibold">{skill.category}</span>
                  {skill.specialization && (
                    <span className="text-white font-medium"> · {skill.specialization}</span>
                  )}
                  {!skill.specialization && skill.name !== skill.category && (
                    <span className="text-white font-medium"> · {skill.name}</span>
                  )}
                  <span className="text-slate-400"> · {skill.level}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      teachingSkills: p.teachingSkills.filter((s) => s.name !== skill.name),
                    }))
                  }
                  aria-label={`Remove teaching skill ${skill.name}`}
                  className="text-slate-400 hover:text-rose-400 shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>

          <div className="space-y-2.5 pt-2.5 border-t border-white/[0.06]">
            <div>
              <label
                htmlFor="teach-category-select"
                className="block text-[11px] font-medium text-slate-400 mb-1"
              >
                1. Choose Category
              </label>
              <select
                id="teach-category-select"
                aria-label="Teaching skill category"
                value={newTeachCategory}
                onChange={(e) => setNewTeachCategory(e.target.value as EditableSkillCategory)}
                className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2 text-xs font-medium text-white focus:border-violet-500 focus:outline-none"
              >
                {EDITABLE_SKILL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="teach-specialization"
                className="block text-[11px] font-medium text-slate-400 mb-1"
              >
                2. Write Specialization in {newTeachCategory}
              </label>
              <input
                id="teach-specialization"
                type="text"
                value={newTeachName}
                onChange={(e) => setNewTeachName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addTeachSkill();
                  }
                }}
                placeholder={CATEGORY_HINTS[newTeachCategory]}
                aria-label="Teaching skill specialization"
                className="w-full min-h-[38px] rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <select
                aria-label="Teaching proficiency level"
                value={newTeachLevel}
                onChange={(e) => setNewTeachLevel(e.target.value as ProficiencyLevel)}
                className="flex-1 min-h-[38px] rounded-xl border border-white/10 bg-[#090D1E] px-2.5 py-2 text-xs text-white"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
              <button
                type="button"
                onClick={addTeachSkill}
                aria-label="Add teaching skill"
                className="flex min-h-[38px] items-center gap-1 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add {newTeachCategory}</span>
              </button>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">Skills I Want to Learn</h2>
            <span className="text-[11px] text-slate-400">{form.learningSkills.length} added</span>
          </div>
          <ul className="space-y-2">
            {form.learningSkills.map((skill) => (
              <li
                key={skill.name}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#0D132B] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="text-emerald-300 font-semibold">{skill.category}</span>
                  {skill.specialization && (
                    <span className="text-white font-medium"> · {skill.specialization}</span>
                  )}
                  {!skill.specialization && skill.name !== skill.category && (
                    <span className="text-white font-medium"> · {skill.name}</span>
                  )}
                  <span className="text-slate-400"> · {skill.level}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      learningSkills: p.learningSkills.filter((s) => s.name !== skill.name),
                    }))
                  }
                  aria-label={`Remove learning skill ${skill.name}`}
                  className="text-slate-400 hover:text-rose-400 shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>

          <div className="space-y-2.5 pt-2.5 border-t border-white/[0.06]">
            <div>
              <label
                htmlFor="learn-category-select"
                className="block text-[11px] font-medium text-slate-400 mb-1"
              >
                1. Choose Category
              </label>
              <select
                id="learn-category-select"
                aria-label="Learning skill category"
                value={newLearnCategory}
                onChange={(e) => setNewLearnCategory(e.target.value as EditableSkillCategory)}
                className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2 text-xs font-medium text-white focus:border-emerald-500 focus:outline-none"
              >
                {EDITABLE_SKILL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="learn-specialization"
                className="block text-[11px] font-medium text-slate-400 mb-1"
              >
                2. Write Specialization in {newLearnCategory}
              </label>
              <input
                id="learn-specialization"
                type="text"
                value={newLearnName}
                onChange={(e) => setNewLearnName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addLearnSkill();
                  }
                }}
                placeholder={CATEGORY_HINTS[newLearnCategory]}
                aria-label="Learning skill specialization"
                className="w-full min-h-[38px] rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <select
                aria-label="Current learning level"
                value={newLearnLevel}
                onChange={(e) => setNewLearnLevel(e.target.value as ProficiencyLevel)}
                className="flex-1 min-h-[38px] rounded-xl border border-white/10 bg-[#090D1E] px-2.5 py-2 text-xs text-white"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
              <button
                type="button"
                onClick={addLearnSkill}
                aria-label="Add learning skill"
                className="flex min-h-[38px] items-center gap-1 rounded-xl bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add {newLearnCategory}</span>
              </button>
            </div>
          </div>
        </section>
      </div>
      )}

      {/* Tab 3: Weekly Availability (Modern Planner) */}
      {activeTab === 'availability' && (
      <section
        role="tabpanel"
        aria-label="Weekly Availability"
        data-testid="profile-panel-availability"
        className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-6"
      >
        <div className="space-y-3.5" data-testid="weekly-availability-planner">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-600/20 text-violet-300">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Weekly Availability
                </h2>
                <p className="text-[11px] text-slate-400">
                  {form.availability.length > 0
                    ? `${form.availability.length} ${
                        form.availability.length === 1 ? 'time slot' : 'time slots'
                      } selected`
                    : 'Tap time blocks or presets that fit your schedule'}
                </p>
              </div>
            </div>

            {form.availability.length > 0 && (
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, availability: [] }))}
                className="text-xs font-medium text-slate-400 hover:text-rose-300 transition-colors"
              >
                Clear all
              </button>
            )}
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap gap-1.5">
            {AVAILABILITY_PRESETS.map((preset) => {
              const active = isPresetActive(form.availability, preset.slots);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      availability: applyAvailabilityPreset(prev.availability, preset.slots),
                    }))
                  }
                  aria-pressed={active}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all ${
                    active
                      ? 'border-violet-500 bg-violet-600 text-white shadow-xs'
                      : 'border-white/10 bg-[#090D1E] text-slate-300 hover:border-violet-400/50 hover:text-white'
                  }`}
                >
                  {active && <Check className="h-3 w-3" />}
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>

          {/* Interactive 7-Day x 3-Time-Block Schedule Grid */}
          <div className="rounded-2xl border border-white/[0.07] bg-[#0D132B] p-3 space-y-2">
            {/* Column Headers */}
            <div className="grid grid-cols-[54px_repeat(3,minmax(0,1fr))] gap-1.5 pb-1 border-b border-white/[0.06]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 self-center">
                Day
              </span>
              {TIME_BLOCKS.map((block) => {
                const Icon =
                  block.id === 'Mornings'
                    ? Sunrise
                    : block.id === 'Afternoons'
                    ? Sun
                    : Moon;
                return (
                  <div
                    key={block.id}
                    className="flex flex-col items-center justify-center text-center py-0.5"
                  >
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-200">
                      <Icon className="h-3 w-3 text-violet-300" />
                      <span>{block.short}</span>
                    </span>
                    <span className="text-[10px] text-slate-500 tabular-nums">{block.range}</span>
                  </div>
                );
              })}
            </div>

            {/* Day Rows */}
            <div className="space-y-1.5">
              {WEEK_DAYS.map((day) => (
                <div
                  key={day}
                  className="grid grid-cols-[54px_repeat(3,minmax(0,1fr))] items-center gap-1.5"
                >
                  <span className="text-xs font-semibold text-slate-300">{day}</span>
                  {TIME_BLOCKS.map((block) => {
                    const slotLabel = formatAvailabilitySlot(day, block.id);
                    const active = form.availability.some(
                      (s) => s.toLowerCase() === slotLabel.toLowerCase()
                    );
                    return (
                      <button
                        key={slotLabel}
                        type="button"
                        onClick={() => toggleAvailability(slotLabel)}
                        aria-label={slotLabel}
                        aria-pressed={active}
                        className={`flex min-h-[34px] items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold transition-all ${
                          active
                            ? 'border-violet-500 bg-violet-600 text-white shadow-xs'
                            : 'border-white/[0.07] bg-[#090D1E] text-slate-400 hover:border-white/20 hover:text-slate-200'
                        }`}
                      >
                        {active ? (
                          <>
                            <Check className="h-3 w-3 shrink-0" />
                            <span>Available</span>
                          </>
                        ) : (
                          <span>—</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Preserve any legacy/custom availability labels outside the 21 standard slots */}
            {form.availability.some(
              (s) => !ALL_STANDARD_SLOTS.some((std) => std.toLowerCase() === s.toLowerCase())
            ) && (
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/[0.06]">
                {form.availability
                  .filter(
                    (s) => !ALL_STANDARD_SLOTS.some((std) => std.toLowerCase() === s.toLowerCase())
                  )
                  .map((customSlot) => (
                    <button
                      key={customSlot}
                      type="button"
                      onClick={() => toggleAvailability(customSlot)}
                      className="inline-flex items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-600/20 px-2.5 py-1 text-[11px] font-medium text-violet-200"
                    >
                      <span>{customSlot}</span>
                      <X className="h-3 w-3" />
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      </section>
      )}

      {/* Tab 4: Formats, Languages & Learning Preferences */}
      {activeTab === 'preferences' && (
      <section
        role="tabpanel"
        aria-label="Preferences"
        data-testid="profile-panel-preferences"
        className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-medium text-slate-300 mb-2">Session Formats</p>
              <div className="flex gap-2">
                {(['online', 'in-person'] as SessionFormat[]).map((fmt) => {
                  const active = form.sessionFormats.includes(fmt);
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => toggleFormat(fmt)}
                      className={`min-h-[36px] rounded-lg border px-4 text-xs font-medium capitalize ${
                        active
                          ? 'border-violet-500/60 bg-violet-600/25 text-white'
                          : 'border-white/10 bg-[#090D1E] text-slate-400'
                      }`}
                    >
                      {fmt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-300">
                Languages ({form.languages.length})
              </p>

              {form.languages.length > 0 ? (
                <ul
                  aria-label="Added languages"
                  className="flex flex-wrap gap-2"
                >
                  {form.languages.map((lang) => (
                    <li
                      key={lang.toLowerCase()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#0D132B] pl-3 pr-1.5 py-1 text-xs font-medium text-slate-100"
                    >
                      <span>{lang}</span>
                      <button
                        type="button"
                        onClick={() => removeLanguage(lang)}
                        aria-label={`Remove language ${lang}`}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-rose-400 transition-colors"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">No languages added yet.</p>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={languageDraft}
                  onChange={(e) => {
                    setLanguageDraft(e.target.value);
                    if (languageError) setLanguageError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addLanguage();
                    }
                  }}
                  placeholder="e.g., English"
                  aria-label="Add language"
                  className="flex-1 min-h-[38px] rounded-xl border border-white/10 bg-[#090D1E] px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={addLanguage}
                  className="min-h-[38px] rounded-xl border border-white/15 bg-white/[0.05] px-3 text-xs font-medium text-white hover:bg-white/[0.1] transition-colors"
                >
                  Add
                </button>
              </div>
              {languageError && (
                <p role="alert" className="text-xs text-amber-300">
                  {languageError}
                </p>
              )}
            </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
          <div>
            <label htmlFor="prof-style" className="block text-xs text-slate-400 mb-1">
              Preferred Teaching Style
            </label>
            <input
              id="prof-style"
              type="text"
              value={form.preferredStyle}
              onChange={(e) => setForm((p) => ({ ...p, preferredStyle: e.target.value }))}
              placeholder="e.g., Step-by-step practice sessions"
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-xs text-white placeholder:text-slate-500"
            />
          </div>
          <div>
            <label htmlFor="prof-goals" className="block text-xs text-slate-400 mb-1">
              Current Learning Goal
            </label>
            <input
              id="prof-goals"
              type="text"
              value={form.learningGoals}
              onChange={(e) => setForm((p) => ({ ...p, learningGoals: e.target.value }))}
              placeholder="e.g., Build a small starter project"
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-xs text-white placeholder:text-slate-500"
            />
          </div>
        </div>
      </section>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-slate-400">
          Changes across all tabs are saved together when you tap Save Profile Changes.
        </p>
        <button
          type="submit"
          className="min-h-[44px] rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-7 text-sm font-semibold text-white shadow-md shadow-violet-950/50 hover:from-violet-500 hover:to-indigo-500"
        >
          Save Profile Changes
        </button>
      </div>

      {showInstallOption && onInstallApp && (
        <section
          data-testid="profile-pwa-install-card"
          className="rounded-2xl border border-violet-500/30 bg-[#121833] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-600/20 text-violet-300">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Install SkillSwap App
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isInstallable
                  ? 'Add SkillSwap to your device for faster access and offline support.'
                  : isIOS
                  ? 'Add SkillSwap to your iPhone or iPad home screen from Safari.'
                  : 'Install SkillSwap on your desktop or mobile home screen for app-like access.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onInstallApp}
            data-testid="profile-install-app-btn"
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-5 text-xs font-semibold text-white shadow-md shadow-violet-950/40 hover:from-violet-500 hover:to-indigo-500 transition-all"
          >
            <Download className="h-4 w-4" />
            <span>Install App</span>
          </button>
        </section>
      )}

      {cropSource && (
        <ImageCropModal
          imageSrc={cropSource}
          onCancel={() => setCropSource(null)}
          onApply={(croppedDataUrl) => {
            setForm((prev) => ({ ...prev, photoURL: croppedDataUrl }));
            setPhotoUrlDraft('');
            setPhotoError(null);
            setCropSource(null);
          }}
        />
      )}
    </form>
  );
}

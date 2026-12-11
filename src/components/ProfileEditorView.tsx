import { Camera, HelpCircle, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AVAILABILITY_SLOTS, SKILL_CATEGORIES } from '../data/seedData';
import type {
  LocationVisibility,
  ProficiencyLevel,
  SessionFormat,
  SkillCategory,
  SkillItem,
  UserProfile,
} from '../types/skillswap';
import { sanitizePhotoUrl } from '../utils/activityHelpers';
import { computeProfileCompletion } from '../utils/matching';
import { formatSkillDisplayName, type PresenceStatusInfo } from '../utils/presence';
import {
  addUniqueLanguage,
  dedupeLanguages,
  removeLanguageEntry,
} from '../utils/profileFields';
import { Avatar } from './Avatar';

interface ProfileEditorViewProps {
  activeUser: UserProfile;
  presence: PresenceStatusInfo;
  onSave: (profile: UserProfile) => void;
  onOpenHowItWorks?: () => void;
}

const EDITABLE_CATEGORIES = SKILL_CATEGORIES.filter(
  (c): c is Exclude<SkillCategory, 'All Skills'> => c !== 'All Skills'
);

const CATEGORY_HINTS: Record<Exclude<SkillCategory, 'All Skills'>, string> = {
  Design: 'e.g., UI/UX Figma, Branding, Poster Layout',
  Guitar: 'e.g., Acoustic Fingerstyle, Chords, Jazz',
  Spanish: 'e.g., Conversational B2, Grammar, Pronunciation',
  Coding: 'e.g., React, TypeScript, Python Basics',
  'Video Editing': 'e.g., DaVinci Resolve, Reels, Color Grading',
  Mathematics: 'e.g., Linear Algebra, Calculus, Statistics',
  Excel: 'e.g., Pivot Tables, Dashboards, Formulas',
};

export function ProfileEditorView({
  activeUser,
  presence,
  onSave,
  onOpenHowItWorks,
}: ProfileEditorViewProps) {
  const [form, setForm] = useState<UserProfile>(() => ({
    ...activeUser,
    languages: dedupeLanguages(activeUser.languages),
  }));
  const [newTeachName, setNewTeachName] = useState('');
  const [newTeachCategory, setNewTeachCategory] =
    useState<Exclude<SkillCategory, 'All Skills'>>('Coding');
  const [newTeachLevel, setNewTeachLevel] = useState<ProficiencyLevel>('Intermediate');

  const [newLearnName, setNewLearnName] = useState('');
  const [newLearnCategory, setNewLearnCategory] =
    useState<Exclude<SkillCategory, 'All Skills'>>('Design');
  const [newLearnLevel, setNewLearnLevel] = useState<ProficiencyLevel>('Beginner');

  const [languageDraft, setLanguageDraft] = useState('');
  const [languageError, setLanguageError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoUrlDraft, setPhotoUrlDraft] = useState(activeUser.photoURL || '');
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
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read image'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('Unsupported image format'));
          img.onload = () => {
            const maxDim = 256;
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const width = Math.max(1, Math.round((img.width || maxDim) * scale));
            const height = Math.max(1, Math.round((img.height || maxDim) * scale));
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas unavailable'));
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          };
          img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
      });

      const safe = sanitizePhotoUrl(dataUrl);
      if (!safe) {
        setPhotoError('Compressed photo exceeded limit. Please try another image.');
        return;
      }
      setForm((prev) => ({ ...prev, photoURL: safe }));
      setPhotoUrlDraft('');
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
      availability: prev.availability.includes(slot)
        ? prev.availability.filter((s) => s !== slot)
        : [...prev.availability, slot],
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
            <span
              data-testid="my-presence-badge"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${presence.badgeClass}`}
            >
              <span className={`h-2 w-2 rounded-full ${presence.dotClass}`} />
              <span>{presence.label}</span>
            </span>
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

        <div className="rounded-2xl border border-white/10 bg-[#121833] px-4 py-3 min-w-[220px]">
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
      </div>

      {/* Basic Info & Profile Picture */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-5">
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

      {/* Skills I Can Teach & Skills I Want to Learn */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
              <p className="text-[11px] font-medium text-slate-400 mb-1.5">
                1. Choose Category
              </p>
              <div
                role="radiogroup"
                aria-label="Teaching skill category"
                className="flex flex-wrap gap-1.5"
              >
                {EDITABLE_CATEGORIES.map((cat) => {
                  const selected = newTeachCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setNewTeachCategory(cat)}
                      className={`min-h-[30px] rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-violet-500/70 bg-violet-600/30 text-white'
                          : 'border-white/10 bg-[#090D1E] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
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
              <p className="text-[11px] font-medium text-slate-400 mb-1.5">
                1. Choose Category
              </p>
              <div
                role="radiogroup"
                aria-label="Learning skill category"
                className="flex flex-wrap gap-1.5"
              >
                {EDITABLE_CATEGORIES.map((cat) => {
                  const selected = newLearnCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setNewLearnCategory(cat)}
                      className={`min-h-[30px] rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-emerald-500/70 bg-emerald-600/25 text-white'
                          : 'border-white/10 bg-[#090D1E] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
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

      {/* Availability, Formats & Languages */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-300">Weekly Availability</p>
            <div className="flex flex-wrap gap-2">
              {AVAILABILITY_SLOTS.map((slot) => {
                const active = form.availability.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => toggleAvailability(slot)}
                    className={`min-h-[34px] rounded-lg border px-3 text-xs font-medium transition-colors ${
                      active
                        ? 'border-violet-500/60 bg-violet-600/25 text-white'
                        : 'border-white/10 bg-[#090D1E] text-slate-400 hover:text-white'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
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

      <div className="flex justify-end">
        <button
          type="submit"
          className="min-h-[44px] rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-7 text-sm font-semibold text-white shadow-md shadow-violet-950/50 hover:from-violet-500 hover:to-indigo-500"
        >
          Save Profile Changes
        </button>
      </div>
    </form>
  );
}

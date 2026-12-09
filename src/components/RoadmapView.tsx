import { CheckSquare, Map, Plus, RefreshCw, Sparkles, Square } from 'lucide-react';
import { useState } from 'react';
import type { ProficiencyLevel, Roadmap, UserProfile } from '../types/skillswap';

interface RoadmapViewProps {
  activeUser: UserProfile;
  roadmaps: Roadmap[];
  onGenerateRoadmap: (params: {
    skillName: string;
    currentLevel: ProficiencyLevel;
    targetGoal: string;
    hoursPerWeek: number;
  }) => Promise<Roadmap>;
  onUpdateRoadmap: (roadmap: Roadmap) => void;
}

export function RoadmapView({
  activeUser,
  roadmaps,
  onGenerateRoadmap,
  onUpdateRoadmap,
}: RoadmapViewProps) {
  const userRoadmaps = roadmaps.filter((r) => r.userId === activeUser.id);
  const [selectedId, setSelectedId] = useState<string>(userRoadmaps[0]?.id ?? '');

  const [skillName, setSkillName] = useState(
    activeUser.learningSkills[0]?.name ?? ''
  );
  const [currentLevel, setCurrentLevel] = useState<ProficiencyLevel>(
    activeUser.learningSkills[0]?.level ?? 'Beginner'
  );
  const [targetGoal, setTargetGoal] = useState(
    activeUser.learningGoals || ''
  );
  const [hoursPerWeek, setHoursPerWeek] = useState(3);
  const [loading, setLoading] = useState(false);
  const [newTaskDrafts, setNewTaskDrafts] = useState<Record<string, string>>({});

  const activeRoadmap =
    userRoadmaps.find((r) => r.id === selectedId) ?? userRoadmaps[0] ?? null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillName.trim() || !targetGoal.trim()) return;
    setLoading(true);
    try {
      const created = await onGenerateRoadmap({
        skillName: skillName.trim(),
        currentLevel,
        targetGoal: targetGoal.trim(),
        hoursPerWeek,
      });
      setSelectedId(created.id);
    } finally {
      setLoading(false);
    }
  };

  const toggleTask = (milestoneId: string, taskId: string) => {
    if (!activeRoadmap) return;
    const nextMilestones = activeRoadmap.milestones.map((ms) => {
      if (ms.id !== milestoneId) return ms;
      const nextTasks = ms.tasks.map((t) =>
        t.id === taskId ? { ...t, done: !t.done } : t
      );
      return {
        ...ms,
        tasks: nextTasks,
        completed: nextTasks.length > 0 && nextTasks.every((t) => t.done),
      };
    });
    onUpdateRoadmap({ ...activeRoadmap, milestones: nextMilestones });
  };

  const updateMilestoneNotes = (milestoneId: string, notes: string) => {
    if (!activeRoadmap) return;
    const nextMilestones = activeRoadmap.milestones.map((ms) =>
      ms.id === milestoneId ? { ...ms, notes } : ms
    );
    onUpdateRoadmap({ ...activeRoadmap, milestones: nextMilestones });
  };

  const addTaskToMilestone = (milestoneId: string) => {
    if (!activeRoadmap) return;
    const label = (newTaskDrafts[milestoneId] ?? '').trim();
    if (!label) return;
    const nextMilestones = activeRoadmap.milestones.map((ms) =>
      ms.id === milestoneId
        ? {
            ...ms,
            tasks: [
              ...ms.tasks,
              { id: `custom-${Date.now()}`, label, done: false },
            ],
            completed: false,
          }
        : ms
    );
    onUpdateRoadmap({ ...activeRoadmap, milestones: nextMilestones });
    setNewTaskDrafts((prev) => ({ ...prev, [milestoneId]: '' }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Learning Roadmaps</h1>
        <p className="text-sm text-slate-400">
          Generate an editable 4-week milestone plan aligned to your exchange sessions.
        </p>
      </div>

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="rm-skill" className="block text-xs text-slate-400 mb-1">
              Target Skill
            </label>
            <input
              id="rm-skill"
              type="text"
              required
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              placeholder="e.g., Target skill"
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white placeholder:text-slate-500"
            />
          </div>
          <div>
            <label htmlFor="rm-level" className="block text-xs text-slate-400 mb-1">
              Current Level
            </label>
            <select
              id="rm-level"
              value={currentLevel}
              onChange={(e) => setCurrentLevel(e.target.value as ProficiencyLevel)}
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
          <div>
            <label htmlFor="rm-hours" className="block text-xs text-slate-400 mb-1">
              Hours / Week
            </label>
            <select
              id="rm-hours"
              value={hoursPerWeek}
              onChange={(e) => setHoursPerWeek(Number(e.target.value))}
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white tabular-nums"
            >
              {[1, 2, 3, 4, 5, 6].map((h) => (
                <option key={h} value={h}>
                  {h} hrs / week
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rm-goal" className="block text-xs text-slate-400 mb-1">
              Target Outcome
            </label>
            <input
              id="rm-goal"
              type="text"
              required
              value={targetGoal}
              onChange={(e) => setTargetGoal(e.target.value)}
              placeholder="e.g., Complete a practical first project"
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#090D1E] px-3 text-sm text-white placeholder:text-slate-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            Roadmaps are flexible suggestions you can adapt with your learning partner.
          </p>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-5 text-xs font-semibold text-white hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{loading ? 'Generating Roadmap...' : 'Generate Roadmap'}</span>
          </button>
        </div>
      </form>

      {/* Saved Roadmaps Selector */}
      {userRoadmaps.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {userRoadmaps.map((rm) => (
            <button
              key={rm.id}
              type="button"
              onClick={() => setSelectedId(rm.id)}
              className={`min-h-[36px] rounded-xl border px-3.5 text-xs font-medium transition-colors ${
                activeRoadmap?.id === rm.id
                  ? 'border-violet-500/60 bg-violet-600/25 text-white'
                  : 'border-white/10 bg-[#121833] text-slate-300 hover:text-white'
              }`}
            >
              {rm.skillName} ({rm.currentLevel})
            </button>
          ))}
        </div>
      )}

      {/* Active Roadmap Milestones */}
      {!activeRoadmap ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-10 text-center space-y-2">
          <Map className="h-8 w-8 text-violet-400 mx-auto" />
          <p className="font-display text-base font-semibold text-white">
            No saved learning roadmap yet
          </p>
          <p className="text-sm text-slate-400">
            Enter a skill and goal above to generate an editable weekly milestone plan.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-white">
                  {activeRoadmap.title}
                </h2>
                <span className="text-xs text-slate-400">·</span>
                <span className="text-xs font-medium text-violet-300">
                  {activeRoadmap.source === 'ai' ? 'AI-generated' : 'Structured fallback'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Goal: {activeRoadmap.targetGoal} · {activeRoadmap.disclaimer}
              </p>
            </div>

            {activeRoadmap.source === 'fallback' && (
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  onGenerateRoadmap({
                    skillName: activeRoadmap.skillName,
                    currentLevel: activeRoadmap.currentLevel,
                    targetGoal: activeRoadmap.targetGoal,
                    hoursPerWeek: activeRoadmap.hoursPerWeek,
                  })
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry with AI</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeRoadmap.milestones.map((ms) => {
              const doneCount = ms.tasks.filter((t) => t.done).length;
              return (
                <article
                  key={ms.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#121833] p-5 space-y-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-violet-300 tabular-nums">
                        Week {ms.week} · {doneCount}/{ms.tasks.length} tasks
                      </p>
                      <h3 className="font-display text-base font-semibold text-white mt-0.5">
                        {ms.title}
                      </h3>
                    </div>
                  </div>

                  <ul className="space-y-2">
                    {ms.tasks.map((task) => (
                      <li key={task.id}>
                        <button
                          type="button"
                          onClick={() => toggleTask(ms.id, task.id)}
                          className="flex w-full items-start gap-2.5 text-left text-sm text-slate-200 hover:text-white"
                        >
                          {task.done ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-slate-500 mt-0.5" />
                          )}
                          <span className={task.done ? 'line-through text-slate-500' : ''}>
                            {task.label}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>

                  {/* Add task */}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={newTaskDrafts[ms.id] ?? ''}
                      onChange={(e) =>
                        setNewTaskDrafts((prev) => ({ ...prev, [ms.id]: e.target.value }))
                      }
                      placeholder="Add custom task..."
                      aria-label={`Add custom task to week ${ms.week}`}
                      className="flex-1 rounded-lg border border-white/10 bg-[#090D1E] px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => addTaskToMilestone(ms.id)}
                      aria-label={`Save task for week ${ms.week}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.08] text-slate-200 hover:bg-violet-600 hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06] space-y-2">
                    <p className="text-xs text-emerald-300/90">
                      Success check: {ms.successCheck}
                    </p>
                    <textarea
                      rows={2}
                      value={ms.notes}
                      onChange={(e) => updateMilestoneNotes(ms.id, e.target.value)}
                      placeholder="Session notes..."
                      aria-label={`Notes for week ${ms.week}`}
                      className="w-full rounded-lg border border-white/10 bg-[#090D1E] p-2 text-xs text-slate-200 placeholder:text-slate-500"
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

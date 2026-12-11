import {
  ArrowLeftRight,
  Compass,
  HelpCircle,
  MessageSquare,
  Sparkles,
  Trophy,
  UserCircle,
  X,
} from 'lucide-react';

interface HowItWorksModalProps {
  onClose: () => void;
  onGoToProfile: () => void;
  onGoToDiscover: () => void;
}

const STEPS = [
  {
    icon: UserCircle,
    title: '1. Set Up Your Teaching & Learning Skills',
    body: 'Open Profile, pick a category (Technology, Design, Education, Music, Languages, Business, Photography, and more), write your specialization, and list what you want to learn.',
  },
  {
    icon: Compass,
    title: '2. Browse Discover & Check Match Rating',
    body: 'See compatible partners ranked by Profile Match Rating (%). Green, grey, and red dots on profile pictures reflect live activity.',
  },
  {
    icon: ArrowLeftRight,
    title: '3. Propose or Counter a Skill Trade',
    body: 'Tap Trade on any profile to offer what you teach in exchange for what they teach — zero money involved. Recipients can Accept, Decline, or Counter-offer.',
  },
  {
    icon: MessageSquare,
    title: '4. Chat & Schedule Sessions Live',
    body: 'Once a request is created, coordinate directly in full-screen Messages and propose 30, 45, or 60-minute sessions in Schedule.',
  },
  {
    icon: Trophy,
    title: '5. Track Progress, Roadmaps & Reviews',
    body: 'Log completed sessions on My Trades, follow AI-assisted 4-week Roadmaps, join Community Challenges for badges, and leave peer reviews after swaps.',
  },
];

export function HowItWorksModal({
  onClose,
  onGoToProfile,
  onGoToDiscover,
}: HowItWorksModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="How SkillSwap works and how to use it"
      data-testid="how-it-works-modal"
    >
      <div className="w-full sm:max-w-xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-white/10 bg-[#121833] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#151D3D] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600/20 text-violet-300">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                How SkillSwap Works
              </h2>
              <p className="text-xs text-slate-400">
                Quick guide to trading skills on this site
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-slate-300 hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="flex items-start gap-3.5 rounded-2xl border border-white/[0.07] bg-[#0D132B] p-3.5"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600/20 text-violet-300">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xs sm:text-sm font-semibold text-white">{step.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{step.body}</p>
                </div>
              </div>
            );
          })}

          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 flex items-start gap-3">
            <Sparkles className="h-4 w-4 text-emerald-300 shrink-0 mt-0.5" />
            <p className="text-xs text-slate-200 leading-relaxed">
              <strong className="text-white">Tip:</strong> Your theme follows your device&apos;s
              system Light/Dark setting by default, and you can switch modes anytime from the
              header corner or Settings.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-white/[0.08] bg-[#0F152D] px-5 py-3.5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToProfile();
            }}
            className="min-h-[38px] rounded-xl border border-white/10 bg-white/[0.04] px-4 text-xs font-semibold text-slate-200 hover:bg-white/[0.08]"
          >
            Edit My Profile
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onGoToDiscover();
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 text-xs font-semibold text-white hover:from-violet-500 hover:to-indigo-500"
          >
            <span>Explore Partners</span>
          </button>
        </div>
      </div>
    </div>
  );
}

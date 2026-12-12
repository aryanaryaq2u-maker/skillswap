import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { BookmarksView, ChallengesView } from './components/BookmarksChallengesViews';
import { DiscoverView } from './components/DiscoverView';
import { ExchangeBuilderModal } from './components/ExchangeBuilderModal';
import { HowItWorksModal } from './components/HowItWorksModal';
import { MessagesView } from './components/MessagesView';
import { MobileNav } from './components/MobileNav';
import { PWAInstallModal } from './components/PWAInstallModal';
import { ProfileDetailModal } from './components/ProfileDetailModal';
import { ProfileEditorView } from './components/ProfileEditorView';
import { RoadmapView } from './components/RoadmapView';
import { ScheduleView } from './components/ScheduleView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TradesView } from './components/TradesView';
import { SKILL_CATEGORIES } from './data/seedData';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useSkillSwapState } from './hooks/useSkillSwapState';
import type { AppView, SkillCategory, UserProfile } from './types/skillswap';
import { countUnreadForUser } from './utils/activityHelpers';
import {
  applyResolvedThemeToDocument,
  getSystemPrefersDark,
  readSavedThemePreference,
  resolveTheme,
  saveThemePreference,
  toggleThemePreference,
  type ThemePreference,
} from './utils/theme';

export default function App() {
  const store = useSkillSwapState();

  const pwa = usePWAInstall();

  const [activeView, setActiveView] = useState<AppView>('discover');
  const [lastNonMessageView, setLastNonMessageView] = useState<AppView>('discover');
  const [selectedCategory, setSelectedCategory] = useState<SkillCategory>('All Skills');
  const [inspectedProfile, setInspectedProfile] = useState<UserProfile | null>(null);
  const [exchangePartner, setExchangePartner] = useState<UserProfile | null>(null);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [welcomeDismissedInSession, setWelcomeDismissedInSession] = useState(false);
  const [discoverHeroDismissed, setDiscoverHeroDismissed] = useState(false);
  const [focusedTradeId, setFocusedTradeId] = useState<string | null>(null);

  const [themePreference, setThemePreference] = useState<ThemePreference>(() =>
    readSavedThemePreference()
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    getSystemPrefersDark()
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    setSystemPrefersDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme = resolveTheme(themePreference, systemPrefersDark);

  useEffect(() => {
    applyResolvedThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  const selectThemePreference = (nextPref: ThemePreference) => {
    setThemePreference(nextPref);
    saveThemePreference(nextPref);
  };

  const toggleTheme = () => {
    const nextPref = toggleThemePreference(themePreference, systemPrefersDark);
    selectThemePreference(nextPref);
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [store.isAuthenticated]);

  const navigateToView = (view: AppView) => {
    if (view !== 'messages') {
      setLastNonMessageView(view);
    }
    setActiveView(view);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const activeUserPresence = store.getPresence(
    store.activeUser.id,
    store.activeUser.lastSeenAt
  );

  const categoryCounts = useMemo(() => {
    const others = store.profiles.filter(
      (p) => p.id !== store.activeUser.id && !store.activeBlockedIds.includes(p.id)
    );
    const counts = {} as Record<SkillCategory, number>;
    for (const cat of SKILL_CATEGORIES) {
      if (cat === 'All Skills') {
        counts[cat] = others.length;
      } else {
        counts[cat] = others.filter(
          (p) =>
            p.teachingSkills.some(
              (s) => s.category === cat || s.name.toLowerCase().includes(cat.toLowerCase())
            ) ||
            p.learningSkills.some(
              (s) => s.category === cat || s.name.toLowerCase().includes(cat.toLowerCase())
            )
        ).length;
      }
    }
    return counts;
  }, [store.profiles, store.activeUser.id, store.activeBlockedIds]);

  const pendingTradesCount = useMemo(
    () =>
      store.trades.filter(
        (t) =>
          (t.recipientId === store.activeUser.id && t.status === 'pending') ||
          (t.requesterId === store.activeUser.id && t.status === 'countered')
      ).length,
    [store.trades, store.activeUser.id]
  );

  const unreadMessagesCount = useMemo(
    () =>
      countUnreadForUser(
        store.messages,
        store.conversations,
        store.activeUser.id
      ),
    [store.messages, store.conversations, store.activeUser.id]
  );

  const combinedBellCount = Math.max(
    pendingTradesCount,
    store.unreadNotificationsCount
  );

  const openQuickTrade = (partner?: UserProfile) => {
    setExchangePartner(partner ?? null);
    setExchangeOpen(true);
  };

  const handleProfileInstallClick = async () => {
    const outcome = await pwa.install();
    if (outcome === 'manual') {
      setInstallGuideOpen(true);
    }
  };

  const showWelcomeModal = pwa.showWelcomePopup && !welcomeDismissedInSession;
  const pwaModal = showWelcomeModal ? (
    <PWAInstallModal
      mode="welcome"
      isInstallable={pwa.isInstallable}
      isIOS={pwa.isIOS}
      onInstall={pwa.install}
      onContinueInWeb={pwa.continueInWeb}
      onClose={() => setWelcomeDismissedInSession(true)}
    />
  ) : installGuideOpen ? (
    <PWAInstallModal
      mode="guide"
      isInstallable={pwa.isInstallable}
      isIOS={pwa.isIOS}
      onInstall={pwa.install}
      onClose={() => setInstallGuideOpen(false)}
    />
  ) : null;

  const toastStack = (
    <div
      aria-live="polite"
      className="fixed bottom-20 right-4 md:bottom-5 md:right-5 z-50 flex flex-col gap-2 max-w-sm"
    >
      {store.toasts.map((toast) => (
        <div
          key={toast.id}
          className="flex items-center gap-2.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#141C3B]/95 px-4 py-3 text-xs font-medium text-slate-900 dark:text-white shadow-xl backdrop-blur-md"
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-300" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => store.dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );

  if (store.isRestoringSession) {
    return (
      <div className="min-h-dvh bg-gradient-to-br from-[#090D1E] via-[#0C1127] to-[#111633] text-slate-100 flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-9 w-9 rounded-full border-2 border-violet-500/30 border-t-violet-400 animate-spin" />
          <p className="text-sm font-medium text-slate-300">Restoring your SkillSwap session...</p>
        </div>
      </div>
    );
  }

  if (!store.isAuthenticated) {
    return (
      <>
        <AuthGate
          onLogin={store.loginWithUsername}
          onSignup={store.signupWithUsername}
          resolvedTheme={resolvedTheme}
          themePreference={themePreference}
          onToggleTheme={toggleTheme}
        />
        {pwaModal}
        {toastStack}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#090D1E] via-[#0C1127] to-[#111633] text-slate-100 flex flex-col md:flex-row">
      {/* Desktop & Tablet Left Sidebar */}
      <Sidebar
        activeView={activeView}
        onSelectView={navigateToView}
        onOpenHowItWorks={() => setHowItWorksOpen(true)}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        categoryCounts={categoryCounts}
        pendingTradesCount={pendingTradesCount}
        unreadMessagesCount={unreadMessagesCount}
        activeUser={store.activeUser}
        presence={activeUserPresence}
        resolvedTheme={resolvedTheme}
        themePreference={themePreference}
        onToggleTheme={toggleTheme}
        onLogout={store.logout}
      />

      {/* Mobile Header + Social-Style Bottom Navigation Bar */}
      <MobileNav
        activeView={activeView}
        onSelectView={navigateToView}
        onOpenQuickTrade={() => openQuickTrade()}
        onOpenHowItWorks={() => setHowItWorksOpen(true)}
        pendingTradesCount={pendingTradesCount}
        unreadMessagesCount={unreadMessagesCount}
        notifications={store.notifications}
        unreadNotificationsCount={store.unreadNotificationsCount}
        onMarkNotificationRead={store.markNotificationRead}
        onMarkAllNotificationsRead={store.markAllNotificationsRead}
        activeUser={store.activeUser}
        presence={activeUserPresence}
        resolvedTheme={resolvedTheme}
        themePreference={themePreference}
        onToggleTheme={toggleTheme}
        showInstallOption={!pwa.isInstalled}
        onInstallApp={handleProfileInstallClick}
        onLogout={store.logout}
      />

      {/* Main Content Area (padded top/bottom on mobile for fixed header & bottom nav) */}
      <main
        className={`flex-1 min-w-0 px-4 sm:px-6 lg:px-8 overflow-x-clip ${
          activeView === 'messages'
            ? 'pt-0 pb-0 md:py-5 md:pb-8'
            : 'pt-20 pb-24 md:py-5 md:pb-8'
        }`}
      >
        <div className="mx-auto max-w-[1220px]">
          {activeView === 'discover' && (
            <DiscoverView
              activeUser={store.activeUser}
              profiles={store.profiles}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              bookmarkedIds={store.activeBookmarks}
              blockedIds={store.activeBlockedIds}
              getPresence={store.getPresence}
              onToggleBookmark={store.toggleBookmark}
              onOpenProfile={(p) => setInspectedProfile(p)}
              onQuickTrade={(p) => openQuickTrade(p)}
              onOpenProfileEditor={() => navigateToView('profile')}
              onOpenSettings={() => navigateToView('settings')}
              notifications={store.notifications}
              pendingNotificationsCount={combinedBellCount}
              onMarkNotificationRead={store.markNotificationRead}
              onMarkAllNotificationsRead={store.markAllNotificationsRead}
              onOpenTrades={() => navigateToView('trades')}
              onOpenMessages={() => navigateToView('messages')}
              onOpenSchedule={() => navigateToView('schedule')}
              heroDismissed={discoverHeroDismissed}
              onDismissHero={() => setDiscoverHeroDismissed(true)}
            />
          )}

          {activeView === 'trades' && (
            <TradesView
              activeUser={store.activeUser}
              profiles={store.profiles}
              trades={store.trades}
              reviews={store.reviews}
              getPresence={store.getPresence}
              onUpdateStatus={store.updateTradeStatus}
              onIncrementProgress={store.incrementTradeProgress}
              onOpenChat={(tradeId) => {
                setFocusedTradeId(tradeId);
                navigateToView('messages');
              }}
              onOpenSchedule={(tradeId) => {
                setFocusedTradeId(tradeId);
                navigateToView('schedule');
              }}
              onSubmitReview={store.submitReview}
              onBrowseDiscover={() => navigateToView('discover')}
            />
          )}

          {activeView === 'messages' && (
            <MessagesView
              activeUser={store.activeUser}
              profiles={store.profiles}
              trades={store.trades}
              conversations={store.conversations}
              messages={store.messages}
              typingByConversation={store.typingByConversation}
              initialTradeId={focusedTradeId}
              getPresence={store.getPresence}
              onBack={() => navigateToView(lastNonMessageView)}
              onSendMessage={store.sendMessage}
              onTypingChange={store.sendTypingIndicator}
              onMarkConversationRead={store.markConversationRead}
              onProposeSession={store.proposeSession}
            />
          )}

          {activeView === 'schedule' && (
            <ScheduleView
              activeUser={store.activeUser}
              profiles={store.profiles}
              trades={store.trades}
              sessions={store.sessions}
              initialTradeId={focusedTradeId}
              onProposeSession={store.proposeSession}
              onUpdateSessionStatus={store.updateSessionStatus}
            />
          )}

          {activeView === 'roadmap' && (
            <RoadmapView
              activeUser={store.activeUser}
              roadmaps={store.roadmaps}
              onGenerateRoadmap={store.generateRoadmap}
              onUpdateRoadmap={store.updateRoadmap}
            />
          )}

          {activeView === 'bookmarks' && (
            <BookmarksView
              activeUser={store.activeUser}
              profiles={store.profiles}
              bookmarkedIds={store.activeBookmarks}
              getPresence={store.getPresence}
              onToggleBookmark={store.toggleBookmark}
              onOpenProfile={(p) => setInspectedProfile(p)}
              onQuickTrade={(p) => openQuickTrade(p)}
              onBrowseDiscover={() => navigateToView('discover')}
            />
          )}

          {activeView === 'challenges' && (
            <ChallengesView
              activeUser={store.activeUser}
              challenges={store.challenges}
              entries={store.challengeEntries}
              onCreateChallenge={store.createChallenge}
              onSubmitEntry={store.submitChallengeEntry}
            />
          )}

          {activeView === 'profile' && (
            <ProfileEditorView
              activeUser={store.activeUser}
              presence={activeUserPresence}
              onSave={store.updateProfile}
              onOpenHowItWorks={() => setHowItWorksOpen(true)}
              showInstallOption={!pwa.isInstalled}
              isInstallable={pwa.isInstallable}
              isIOS={pwa.isIOS}
              onInstallApp={handleProfileInstallClick}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              activeUser={store.activeUser}
              profiles={store.profiles}
              blockedIds={store.activeBlockedIds}
              reports={store.reports}
              notificationPrefs={store.notificationPrefs}
              onUpdatePrefs={store.updateNotificationPrefs}
              themePreference={themePreference}
              resolvedTheme={resolvedTheme}
              onSelectThemePreference={selectThemePreference}
              onUnblockUser={store.toggleBlockUser}
              onLogout={store.logout}
            />
          )}
        </div>
      </main>

      {/* Profile Detail Modal */}
      {inspectedProfile && (
        <ProfileDetailModal
          profile={inspectedProfile}
          activeUser={store.activeUser}
          presence={store.getPresence(inspectedProfile.id, inspectedProfile.lastSeenAt)}
          reviews={store.reviews}
          allProfiles={store.profiles}
          isBookmarked={store.activeBookmarks.includes(inspectedProfile.id)}
          isBlocked={store.activeBlockedIds.includes(inspectedProfile.id)}
          onClose={() => setInspectedProfile(null)}
          onToggleBookmark={() => store.toggleBookmark(inspectedProfile.id)}
          onRequestExchange={() => {
            const target = inspectedProfile;
            setInspectedProfile(null);
            openQuickTrade(target);
          }}
          onToggleBlock={() => {
            store.toggleBlockUser(inspectedProfile.id);
            setInspectedProfile(null);
          }}
          onSubmitReport={(reason, details) =>
            store.submitSafetyReport(inspectedProfile.id, reason, details)
          }
        />
      )}

      {/* Exchange Request Builder Modal */}
      {exchangeOpen && (
        <ExchangeBuilderModal
          activeUser={store.activeUser}
          candidates={store.profiles}
          initialPartner={exchangePartner}
          getPresence={store.getPresence}
          onClose={() => setExchangeOpen(false)}
          onSubmit={async (payload) => {
            await store.createExchangeRequest(payload);
            setExchangeOpen(false);
            navigateToView('trades');
          }}
        />
      )}

      {/* How SkillSwap Works Modal */}
      {howItWorksOpen && (
        <HowItWorksModal
          onClose={() => setHowItWorksOpen(false)}
          onGoToProfile={() => navigateToView('profile')}
          onGoToDiscover={() => navigateToView('discover')}
        />
      )}

      {pwaModal}
      {toastStack}
    </div>
  );
}

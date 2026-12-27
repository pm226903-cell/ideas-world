import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import {
  Search,
  Globe,
  Moon,
  Sun,
  ArrowRight,
  Loader2,
  Database,
  CheckCircle2,
} from 'lucide-react';
import { ADMIN_EMAIL, auth, testConnection } from './lib/firebase';
import {
  IDEA_CATEGORIES,
  type AppNotification,
  type ContentReport,
  type Idea,
  type IdeaCategory,
  type Language,
  type ReportReason,
  type SavedIdeaRef,
  type UserProfile,
} from './lib/types';
import { HERO_IMAGE_PATH, SHOWCASE_PREVIEW_IDEAS } from './lib/sampleIdeas';
import { t } from './lib/i18n';
import {
  ensureUserProfile,
  fetchAllProfiles,
  fetchIdeaById,
  fetchNotifications,
  getPrivateInfo,
  fetchPublicIdeas,
  fetchSavedIdeaRefs,
  seedSampleIdeasToFirestore,
  submitReport,
} from './services/ideasService';
import { Navbar, type NavTab } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { IdeaCard } from './components/IdeaCard';
import { IdeaEditorModal } from './components/IdeaEditorModal';
import { IdeaDetailModal } from './components/IdeaDetailModal';
import { CommunityChatView } from './components/CommunityChatView';
import { MessagesView } from './components/MessagesView';
import { DashboardView } from './components/DashboardView';
import { ProfileModal } from './components/ProfileModal';
import { ReportModal } from './components/ReportModal';

type SortMode = 'newest' | 'oldest' | 'trending';

function getMillis(val: Idea['createdAt']): number {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  if (typeof val.toMillis === 'function') return val.toMillis();
  return 0;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('explore');
  const [language, setLanguage] = useState<Language>(() => {
    try {
      return localStorage.getItem('iw_lang') === 'te' ? 'te' : 'en';
    } catch {
      return 'en';
    }
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('iw_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // Auth & profile state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>([]);
  const [savedRefs, setSavedRefs] = useState<SavedIdeaRef[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Data state
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [creatorCount, setCreatorCount] = useState(0);
  const [loadingIdeas, setLoadingIdeas] = useState(true);
  const [seeding, setSeeding] = useState(false);

  // Filter / Search / Sort
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<IdeaCategory | 'All'>('All');
  const [sortMode, setSortMode] = useState<SortMode>('newest');

  // Modals & navigation targets
  const [authOpen, setAuthOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<Idea | null>(null);
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [profileModalUid, setProfileModalUid] = useState<string | null>(null);
  const [dmInitialPeer, setDmInitialPeer] = useState<UserProfile | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: ContentReport['targetType'];
    id: string;
    title: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Apply dark mode class cleanly on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('iw_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem('iw_lang', language);
    } catch {
      // Ignore storage error
    }
  }, [language]);

  const loadIdeas = async () => {
    setLoadingIdeas(true);
    try {
      const [publicList, profiles] = await Promise.all([
        fetchPublicIdeas(),
        fetchAllProfiles().catch(() => [] as UserProfile[]),
      ]);
      setIdeas(publicList);
      setCreatorCount(profiles.length);
    } catch {
      setIdeas([]);
    } finally {
      setLoadingIdeas(false);
    }
  };

  // Boot connection check & initial data
  useEffect(() => {
    testConnection();
    loadIdeas();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          if (user.emailVerified) {
            const prof = await ensureUserProfile({
              uid: user.uid,
              email: user.email || '',
              fullName: user.displayName || user.email?.split('@')[0] || 'Creator',
              photoUrl: user.photoURL || '',
              language,
            });
            setCurrentUser(prof);
            if (prof.language === 'te' || prof.language === 'en') {
              setLanguage(prof.language);
            }
            const [priv, saved, notifs] = await Promise.all([
              getPrivateInfo(user.uid).catch(() => null),
              fetchSavedIdeaRefs(user.uid).catch(() => [] as SavedIdeaRef[]),
              fetchNotifications(user.uid).catch(() => [] as AppNotification[]),
            ]);
            setBlockedUserIds(priv?.blockedUserIds || []);
            setSavedRefs(saved);
            setNotifications(notifs);
          } else {
            setCurrentUser(null);
            setSavedRefs([]);
            setNotifications([]);
          }
        } catch (err) {
          console.error('Auth profile sync error:', err);
        }
      } else {
        setCurrentUser(null);
        setBlockedUserIds([]);
        setSavedRefs([]);
        setNotifications([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Handle ?idea=<id> deep-link
  useEffect(() => {
    if (loadingIdeas) return;
    const params = new URLSearchParams(window.location.search);
    const ideaId = params.get('idea');
    if (!ideaId) return;
    const found =
      ideas.find((i) => i.id === ideaId) ||
      SHOWCASE_PREVIEW_IDEAS.find((i) => i.id === ideaId);
    if (found) {
      setSelectedIdea(found);
    } else {
      fetchIdeaById(ideaId)
        .then((remote) => {
          if (remote) setSelectedIdea(remote);
        })
        .catch(() => undefined);
    }
  }, [loadingIdeas]);

  const isAdmin =
    !!firebaseUser &&
    firebaseUser.emailVerified &&
    firebaseUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const usingPreview = !loadingIdeas && ideas.length === 0;
  const displayedSource = usingPreview ? SHOWCASE_PREVIEW_IDEAS : ideas;

  const filteredIdeas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = displayedSource.filter((idea) => {
      if (selectedCategory !== 'All' && idea.category !== selectedCategory) return false;
      if (!q) return true;
      const inTitle = idea.title.toLowerCase().includes(q);
      const inDesc = idea.description.toLowerCase().includes(q);
      const inTags = (idea.tags || []).some((tg) => tg.toLowerCase().includes(q));
      const inAuthor = idea.authorName.toLowerCase().includes(q) || idea.authorUsername.toLowerCase().includes(q);
      return inTitle || inDesc || inTags || inAuthor;
    });

    const sorted = [...filtered];
    if (sortMode === 'oldest') {
      sorted.sort((a, b) => getMillis(a.createdAt) - getMillis(b.createdAt));
    } else if (sortMode === 'trending') {
      sorted.sort((a, b) => {
        const sa = a.likesCount * 2 + a.commentsCount * 3 + a.savesCount * 2;
        const sb = b.likesCount * 2 + b.commentsCount * 3 + b.savesCount * 2;
        return sb - sa;
      });
    } else {
      sorted.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
    }
    return sorted;
  }, [displayedSource, searchQuery, selectedCategory, sortMode]);

  const trendingIdeas = useMemo(() => {
    return [...displayedSource].sort((a, b) => {
      const sa = a.likesCount * 2 + a.commentsCount * 3 + a.savesCount * 2;
      const sb = b.likesCount * 2 + b.commentsCount * 3 + b.savesCount * 2;
      return sb - sa;
    });
  }, [displayedSource]);

  const myIdeas = useMemo(
    () => (currentUser ? ideas.filter((i) => i.authorId === currentUser.uid) : []),
    [ideas, currentUser?.uid]
  );

  const totalLikes = displayedSource.reduce((sum, i) => sum + (i.likesCount || 0), 0);
  const totalDownloads = displayedSource.reduce((sum, i) => sum + (i.downloadsCount || 0), 0);
  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const savedIdSet = new Set(savedRefs.map((r) => r.ideaId));

  const handlePrimaryAction = () => {
    if (!currentUser) {
      setAuthOpen(true);
    } else {
      setEditingIdea(null);
      setEditorOpen(true);
    }
  };

  const handleSeedSamples = async () => {
    if (!currentUser) {
      setAuthOpen(true);
      return;
    }
    setSeeding(true);
    try {
      await seedSampleIdeasToFirestore(currentUser);
      await loadIdeas();
      notify('Sample ideas published to your community feed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to publish sample ideas.');
    } finally {
      setSeeding(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setCurrentUser(null);
    setActiveTab('explore');
    notify('Signed out.');
  };

  const handleResendVerification = async () => {
    if (!firebaseUser) return;
    try {
      await sendEmailVerification(firebaseUser);
      notify('Verification email sent. Check your inbox and spam folder.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not resend verification email right now.');
    }
  };

  const handleReportSubmit = async (reason: ReportReason, details: string) => {
    if (!currentUser || !reportTarget) return;
    await submitReport({
      reporter: currentUser,
      targetType: reportTarget.type,
      targetId: reportTarget.id,
      targetTitle: reportTarget.title,
      reason,
      details,
    });
    notify('Thank you — your report has been sent to moderators.');
  };

  const handleMessageCreator = (profile: UserProfile) => {
    setDmInitialPeer(profile);
    setSelectedIdea(null);
    setActiveTab('messages');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9]">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isSignedIn={!!currentUser}
        onPrimaryAction={handlePrimaryAction}
        language={language}
        unreadCount={unreadNotifs}
      />

      {/* Verification banner strictly for signed-in unverified email/password users */}
      {authReady && firebaseUser && !firebaseUser.emailVerified && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60">
          <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
            <span>{t(language, 'verifyBanner')}</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleResendVerification}
                className="font-semibold underline cursor-pointer"
              >
                {t(language, 'resendVerify')}
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="font-medium hover:underline cursor-pointer"
              >
                I verified
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1 w-full max-w-[1280px] mx-auto px-5 md:px-8 py-8 md:py-12">
        {/* ─── EXPLORE TAB ─── */}
        {activeTab === 'explore' && (
          <div className="space-y-12">
            {/* Split-Screen Editorial Hero */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center py-2">
                <p className="text-xs font-semibold tracking-[0.08em] text-[#1D4ED8] dark:text-blue-400 mb-4">
                  {t(language, 'tagline')}
                </p>
                <h1 className="text-[clamp(2.1rem,3.6vw,3.35rem)] font-bold tracking-[-0.03em] leading-[1.08] text-slate-950 dark:text-white">
                  {t(language, 'heroTitle')}
                </h1>
                <p className="mt-5 text-[15px] md:text-base leading-[1.68] text-slate-600 dark:text-slate-400 max-w-[54ch]">
                  {t(language, 'heroLead')}
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={handlePrimaryAction}
                    className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {t(language, 'startSharing')}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#ideas-feed"
                    className="text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-[#1D4ED8] dark:hover:text-blue-400 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
                  >
                    {t(language, 'exploreIdeas')}
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="w-full h-full min-h-[260px] lg:min-h-[380px] rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800">
                  <img
                    src={HERO_IMAGE_PATH}
                    alt="Sunlit innovation studio desk with blueprints, sketchbooks, and architectural scale model"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </section>

            {/* Full-width Quantitative Strip */}
            <section className="grid grid-cols-2 md:grid-cols-4 gap-6 py-6 border-y border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-2xl md:text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {displayedSource.length}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {t(language, 'statPublicIdeas')}
                </div>
              </div>
              <div>
                <div className="text-2xl md:text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {usingPreview ? 4 : Math.max(creatorCount, 1)}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {t(language, 'statCreators')}
                </div>
              </div>
              <div>
                <div className="text-2xl md:text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {totalLikes}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {t(language, 'statLikes')}
                </div>
              </div>
              <div>
                <div className="text-2xl md:text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {totalDownloads}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {t(language, 'statDownloads')}
                </div>
              </div>
            </section>

            {/* Discovery Feed */}
            <section id="ideas-feed" className="space-y-6 scroll-mt-20">
              {/* Workspace Toolbar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t(language, 'searchPlaceholder')}
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    aria-label="Sort ideas"
                    className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <option value="newest">{t(language, 'sortNewest')}</option>
                    <option value="oldest">{t(language, 'sortOldest')}</option>
                    <option value="trending">{t(language, 'sortTrending')}</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setLanguage((l) => (l === 'en' ? 'te' : 'en'))}
                    className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    title="Switch language"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    {language === 'en' ? 'తెలుగు' : 'EN'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDarkMode((d) => !d)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label="Toggle light or dark mode"
                  >
                    {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Interactive Category Filter Buttons */}
              <div className="flex items-center gap-1.5 overflow-x-auto clean-scroll pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('All')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === 'All'
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                  }`}
                >
                  {t(language, 'allCategories')}
                </button>
                {IDEA_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t(language, `cat_${cat}`)}
                  </button>
                ))}
              </div>

              {/* Honest Preview Notice & Explicit Seeding Control */}
              {usingPreview && (
                <div className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400 shrink-0" />
                    <span>{t(language, 'previewNotice')}</span>
                  </div>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedSamples}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {seeding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {t(language, 'loadSamples')}
                  </button>
                </div>
              )}

              {/* Ideas Cards */}
              {loadingIdeas ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredIdeas.length === 0 ? (
                <div className="py-16 text-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-6">
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {t(language, 'noIdeasTitle')}
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 mb-5 max-w-md mx-auto">
                    {t(language, 'noIdeasDesc')}
                  </p>
                  <button
                    type="button"
                    onClick={handlePrimaryAction}
                    className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
                  >
                    {t(language, 'shareIdea')}
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {filteredIdeas.length > 0 && selectedCategory === 'All' && !searchQuery.trim() && (
                    <IdeaCard
                      idea={filteredIdeas[0]}
                      language={language}
                      featured
                      onOpen={setSelectedIdea}
                      onOpenAuthor={setProfileModalUid}
                    />
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {(selectedCategory === 'All' && !searchQuery.trim()
                      ? filteredIdeas.slice(1)
                      : filteredIdeas
                    ).map((idea) => (
                      <IdeaCard
                        key={idea.id}
                        idea={idea}
                        language={language}
                        onOpen={setSelectedIdea}
                        onOpenAuthor={setProfileModalUid}
                      />
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {/* ─── TRENDING TAB ─── */}
        {activeTab === 'trending' && (
          <div className="space-y-8">
            <div>
              <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {t(language, 'trendingTitle')}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                {t(language, 'trendingSubtitle')}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {trendingIdeas.map((idea) => (
                <IdeaCard
                  key={idea.id}
                  idea={idea}
                  language={language}
                  onOpen={setSelectedIdea}
                  onOpenAuthor={setProfileModalUid}
                />
              ))}
            </div>
          </div>
        )}

        {/* ─── COMMUNITY CHAT TAB ─── */}
        {activeTab === 'community' && (
          <CommunityChatView
            currentUser={currentUser}
            isAdmin={isAdmin}
            language={language}
            onRequireAuth={() => setAuthOpen(true)}
            onOpenAuthor={setProfileModalUid}
            onReport={(id, title) => setReportTarget({ type: 'chat', id, title })}
            onNotify={notify}
          />
        )}

        {/* ─── PRIVATE MESSAGES TAB ─── */}
        {activeTab === 'messages' && (
          <MessagesView
            currentUser={currentUser}
            blockedUserIds={blockedUserIds}
            initialPeer={dmInitialPeer}
            language={language}
            onRequireAuth={() => setAuthOpen(true)}
            onBlockedChange={setBlockedUserIds}
            onNotify={notify}
          />
        )}

        {/* ─── DASHBOARD TAB ─── */}
        {activeTab === 'dashboard' && (
          <DashboardView
            currentUser={currentUser}
            authEmail={firebaseUser?.email || ''}
            emailVerified={!!firebaseUser?.emailVerified}
            isAdmin={isAdmin}
            myIdeas={myIdeas}
            allIdeas={ideas}
            savedRefs={savedRefs}
            notifications={notifications}
            language={language}
            darkMode={darkMode}
            onToggleDarkMode={() => setDarkMode((d) => !d)}
            onChangeLanguage={setLanguage}
            onRequireAuth={() => setAuthOpen(true)}
            onLogout={handleLogout}
            onResendVerification={handleResendVerification}
            onOpenIdea={setSelectedIdea}
            onOpenAuthor={setProfileModalUid}
            onProfileUpdated={setCurrentUser}
            onNotificationsChange={setNotifications}
            onCreateIdea={handlePrimaryAction}
            onIdeasMutated={loadIdeas}
            onNotify={notify}
          />
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 mt-12">
        <div className="max-w-[1280px] mx-auto px-5 md:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>{t(language, 'footerCopy')}</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`cursor-pointer ${language === 'en' ? 'font-semibold text-slate-900 dark:text-slate-100' : 'hover:underline'}`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('te')}
              className={`cursor-pointer ${language === 'te' ? 'font-semibold text-slate-900 dark:text-slate-100' : 'hover:underline'}`}
            >
              తెలుగు
            </button>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        language={language}
        onAuthenticated={(profile) => {
          setCurrentUser(profile);
          notify(`Welcome, ${profile.fullName}!`);
          loadIdeas();
        }}
      />

      <IdeaEditorModal
        open={editorOpen}
        editingIdea={editingIdea}
        author={currentUser}
        language={language}
        onClose={() => {
          setEditorOpen(false);
          setEditingIdea(null);
        }}
        onRequireAuth={() => setAuthOpen(true)}
        onSaved={(savedIdea, isEdit) => {
          if (savedIdea) {
            if (isEdit) {
              setIdeas((prev) => prev.map((i) => (i.id === savedIdea.id ? savedIdea : i)));
              if (selectedIdea?.id === savedIdea.id) setSelectedIdea(savedIdea);
              notify('Idea updated.');
            } else {
              setIdeas((prev) => [savedIdea, ...prev]);
              notify('Idea published to the world.');
            }
          } else {
            loadIdeas();
          }
        }}
      />

      <IdeaDetailModal
        idea={selectedIdea}
        currentUser={currentUser}
        isAdmin={isAdmin}
        isSavedInitial={selectedIdea ? savedIdSet.has(selectedIdea.id) : false}
        language={language}
        onClose={() => setSelectedIdea(null)}
        onRequireAuth={() => setAuthOpen(true)}
        onEditIdea={(idea) => {
          setSelectedIdea(null);
          setEditingIdea(idea);
          setEditorOpen(true);
        }}
        onDeletedIdea={(ideaId) => {
          setIdeas((prev) => prev.filter((i) => i.id !== ideaId));
        }}
        onIdeaUpdated={(updated) => {
          setIdeas((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
          setSelectedIdea(updated);
        }}
        onToggleSavedState={(ideaId, isSaved) => {
          setSavedRefs((prev) => {
            if (isSaved) {
              if (prev.some((r) => r.ideaId === ideaId)) return prev;
              const match = ideas.find((i) => i.id === ideaId);
              return [
                ...prev,
                {
                  uid: currentUser?.uid || '',
                  ideaId,
                  title: match?.title || '',
                  category: match?.category || '',
                },
              ];
            }
            return prev.filter((r) => r.ideaId !== ideaId);
          });
        }}
        onOpenAuthor={(uid) => {
          setSelectedIdea(null);
          setProfileModalUid(uid);
        }}
        onMessageAuthor={handleMessageCreator}
        onReport={(type, id, title) => setReportTarget({ type, id, title })}
        onNotify={notify}
      />

      <ProfileModal
        profileUid={profileModalUid}
        currentUser={currentUser}
        language={language}
        onClose={() => setProfileModalUid(null)}
        onRequireAuth={() => setAuthOpen(true)}
        onOpenIdea={setSelectedIdea}
        onMessageCreator={handleMessageCreator}
        onNotify={notify}
      />

      <ReportModal
        open={!!reportTarget}
        targetType={reportTarget?.type || 'idea'}
        targetTitle={reportTarget?.title || ''}
        onClose={() => setReportTarget(null)}
        onSubmit={handleReportSubmit}
      />

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg flex items-center gap-2 max-w-sm"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

import { useRef, useState, type FormEvent } from 'react';
import {
  LogOut,
  CheckCheck,
  Award,
  Camera,
  Loader2,
  Moon,
  Sun,
  Globe,
  ShieldCheck,
} from 'lucide-react';
import {
  VALIDATION,
  computeUserBadges,
  formatRelativeDate,
  type AppNotification,
  type Idea,
  type Language,
  type SavedIdeaRef,
  type UserProfile,
} from '../lib/types';
import { t } from '../lib/i18n';
import {
  markAllNotificationsRead,
  markNotificationRead,
  normalizeUsername,
  updateUserProfile,
  uploadAvatarImage,
} from '../services/ideasService';
import { IdeaCard } from './IdeaCard';
import { AdminPanel } from './AdminPanel';

type DashTab = 'my-ideas' | 'saved' | 'notifications' | 'badges' | 'settings' | 'admin';

interface DashboardViewProps {
  currentUser: UserProfile | null;
  authEmail: string;
  emailVerified: boolean;
  isAdmin: boolean;
  myIdeas: Idea[];
  allIdeas: Idea[];
  savedRefs: SavedIdeaRef[];
  notifications: AppNotification[];
  language: Language;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onChangeLanguage: (lang: Language) => void;
  onRequireAuth: () => void;
  onLogout: () => void;
  onResendVerification: () => void;
  onOpenIdea: (idea: Idea) => void;
  onOpenAuthor: (uid: string) => void;
  onProfileUpdated: (next: UserProfile) => void;
  onNotificationsChange: (next: AppNotification[]) => void;
  onCreateIdea: () => void;
  onIdeasMutated: () => void;
  onNotify: (msg: string) => void;
}

export function DashboardView({
  currentUser,
  authEmail,
  emailVerified,
  isAdmin,
  myIdeas,
  allIdeas,
  savedRefs,
  notifications,
  language,
  darkMode,
  onToggleDarkMode,
  onChangeLanguage,
  onRequireAuth,
  onLogout,
  onResendVerification,
  onOpenIdea,
  onOpenAuthor,
  onProfileUpdated,
  onNotificationsChange,
  onCreateIdea,
  onIdeasMutated,
  onNotify,
}: DashboardViewProps) {
  const [tab, setTab] = useState<DashTab>('my-ideas');
  const [fullName, setFullName] = useState(currentUser?.fullName || '');
  const [username, setUsername] = useState(currentUser?.username || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [photoUrl, setPhotoUrl] = useState(currentUser?.photoUrl || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarRef = useRef<HTMLInputElement>(null);

  if (!currentUser) {
    return (
      <div className="max-w-3xl mx-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          {t(language, 'dashboardTitle')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Sign in to manage your ideas, saved bookmarks, notifications, community badges, language preferences, and profile.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
          >
            {t(language, 'signIn')}
          </button>
          <button
            type="button"
            onClick={() => onChangeLanguage(language === 'en' ? 'te' : 'en')}
            className="px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-4 h-4" />
            {language === 'en' ? 'తెలుగు' : 'English'}
          </button>
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {darkMode ? 'Light' : 'Dark'}
          </button>
        </div>
      </div>
    );
  }

  const totalLikesReceived = myIdeas.reduce((sum, i) => sum + (i.likesCount || 0), 0);
  const savedIds = new Set(savedRefs.map((r) => r.ideaId));
  const savedIdeas = allIdeas.filter((i) => savedIds.has(i.id));
  const unreadNotifs = notifications.filter((n) => !n.read).length;
  const badges = computeUserBadges(currentUser, totalLikesReceived, savedRefs.length);

  const openSettingsTab = () => {
    setFullName(currentUser.fullName);
    setUsername(currentUser.username);
    setBio(currentUser.bio || '');
    setPhotoUrl(currentUser.photoUrl || '');
    setTab('settings');
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await updateUserProfile({
        current: currentUser,
        fullName,
        username,
        bio,
        photoUrl,
        language,
      });
      onProfileUpdated(updated);
      onNotify('Profile saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const url = await uploadAvatarImage(currentUser.uid, file);
      setPhotoUrl(url);
      onNotify('Photo uploaded — click Save Profile to apply.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Avatar upload failed (check Storage rules).');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead(currentUser.uid, notifications);
    onNotificationsChange(notifications.map((n) => ({ ...n, read: true })));
  };

  const tabs: { id: DashTab; label: string }[] = [
    { id: 'my-ideas', label: `${t(language, 'tabMyIdeas')} (${myIdeas.length})` },
    { id: 'saved', label: `${t(language, 'tabSaved')} (${savedIdeas.length})` },
    {
      id: 'notifications',
      label: unreadNotifs > 0 ? `${t(language, 'tabNotifications')} (${unreadNotifs})` : t(language, 'tabNotifications'),
    },
    { id: 'badges', label: t(language, 'tabBadges') },
    { id: 'settings', label: t(language, 'tabSettings') },
  ];
  if (isAdmin) {
    tabs.push({ id: 'admin', label: t(language, 'tabAdmin') });
  }

  return (
    <div className="space-y-8">
      {/* Header summary */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-slate-200 dark:bg-slate-800 text-xl font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center overflow-hidden shrink-0">
            {currentUser.photoUrl ? (
              <img
                src={currentUser.photoUrl}
                alt={currentUser.fullName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              currentUser.fullName.slice(0, 1).toUpperCase()
            )}
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {currentUser.fullName}
            </h1>
            <div className="text-sm text-slate-500 dark:text-slate-400">
              @{currentUser.username}
              {isAdmin && (
                <>
                  <span className="mx-2">·</span>
                  <span className="inline-flex items-center gap-1 text-[#1D4ED8] dark:text-blue-400 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Administrator
                  </span>
                </>
              )}
            </div>
            {currentUser.bio && (
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-lg">
                {currentUser.bio}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeLanguage(language === 'en' ? 'te' : 'en')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5" />
            {language === 'en' ? 'EN / తెలుగు' : 'తెలుగు / EN'}
          </button>
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {darkMode ? 'Light' : 'Dark'}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t(language, 'logout')}
          </button>
        </div>
      </div>

      {/* Real numeric stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
        <div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {myIdeas.length}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Published Ideas</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {totalLikesReceived}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Likes Received</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {currentUser.followersCount}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Followers</div>
        </div>
        <div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {savedIdeas.length}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Saved Ideas</div>
        </div>
      </div>

      {/* Segmented Dashboard Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto clean-scroll border-b border-slate-200 dark:border-slate-800 pb-0">
        {tabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => (item.id === 'settings' ? openSettingsTab() : setTab(item.id))}
              className={`px-4 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#1D4ED8] text-[#1D4ED8] dark:text-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'my-ideas' && (
        myIdeas.length === 0 ? (
          <div className="py-12 text-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              You have not published any ideas yet.
            </p>
            <button
              type="button"
              onClick={onCreateIdea}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
            >
              {t(language, 'shareIdea')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {myIdeas.map((idea) => (
              <IdeaCard
                key={idea.id}
                idea={idea}
                language={language}
                onOpen={onOpenIdea}
                onOpenAuthor={onOpenAuthor}
              />
            ))}
          </div>
        )
      )}

      {tab === 'saved' && (
        savedIdeas.length === 0 ? (
          <div className="py-12 text-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Ideas you save while exploring will appear here for quick reference.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {savedIdeas.map((idea) => (
              <IdeaCard
                key={idea.id}
                idea={idea}
                language={language}
                onOpen={onOpenIdea}
                onOpenAuthor={onOpenAuthor}
              />
            ))}
          </div>
        )
      )}

      {tab === 'notifications' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t(language, 'tabNotifications')}
            </h2>
            {unreadNotifs > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400 inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {t(language, 'markAllRead')}
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="py-10 text-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl text-sm text-slate-500">
              No notifications yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#111827]">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={async () => {
                    if (!n.read) {
                      await markNotificationRead(currentUser.uid, n.id);
                      onNotificationsChange(
                        notifications.map((x) => (x.id === n.id ? { ...x, read: true } : x))
                      );
                    }
                    const found = allIdeas.find((i) => i.id === n.targetId);
                    if (found) onOpenIdea(found);
                  }}
                  className={`w-full text-left px-5 py-4 flex items-start justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer ${
                    n.read ? 'opacity-70' : ''
                  }`}
                >
                  <div>
                    <div className={`text-sm ${n.read ? 'text-slate-700 dark:text-slate-300' : 'font-semibold text-slate-900 dark:text-slate-100'}`}>
                      {n.message}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {formatRelativeDate(n.createdAt)} · {n.type}
                    </div>
                  </div>
                  {!n.read && (
                    <span className="text-[11px] font-medium text-[#1D4ED8] dark:text-blue-400 shrink-0">
                      New
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'badges' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {badges.map((badge) => (
            <div
              key={badge.id}
              className={`p-5 rounded-xl border ${
                badge.unlocked
                  ? 'bg-white dark:bg-[#111827] border-[#1D4ED8]/40'
                  : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-65'
              }`}
            >
              <Award
                className={`w-5 h-5 mb-3 ${
                  badge.unlocked ? 'text-[#1D4ED8] dark:text-blue-400' : 'text-slate-400'
                }`}
              />
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {badge.title}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                {badge.description}
              </p>
              <div className="mt-3 text-[11px] font-medium text-slate-500">
                {badge.unlocked ? 'Earned' : 'Locked'}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'settings' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t(language, 'editProfile')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Private email: {authEmail} ({emailVerified ? 'Verified' : 'Unverified'})
              </p>
            </div>
            {!emailVerified && (
              <button
                type="button"
                onClick={onResendVerification}
                className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer shrink-0"
              >
                {t(language, 'resendVerify')}
              </button>
            )}
          </div>

          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex items-center justify-center text-lg font-semibold text-slate-600 shrink-0">
              {photoUrl ? (
                <img src={photoUrl} alt="Profile preview" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              ) : (
                (fullName || currentUser.fullName).slice(0, 1).toUpperCase()
              )}
            </div>
            <div className="space-y-2 flex-1">
              <input
                ref={avatarRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => avatarRef.current?.click()}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {uploadingAvatar ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                Upload Photo
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                maxLength={VALIDATION.FULL_NAME_MAX}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Unique Username
              </label>
              <input
                type="text"
                required
                maxLength={VALIDATION.USERNAME_MAX}
                value={username}
                onChange={(e) => setUsername(normalizeUsername(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Bio
            </label>
            <textarea
              rows={3}
              maxLength={VALIDATION.BIO_MAX}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell the community what you love building or researching…"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {t(language, 'languageLabel')}
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                className={`px-4 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                  language === 'en'
                    ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-blue-400'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                {t(language, 'english')}
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('te')}
                className={`px-4 py-2 text-xs font-medium rounded-lg border cursor-pointer ${
                  language === 'te'
                    ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-blue-400'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                }`}
              >
                {t(language, 'telugu')}
              </button>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Profile
            </button>
          </div>
        </form>
      )}

      {tab === 'admin' && isAdmin && (
        <AdminPanel
          ideas={allIdeas}
          language={language}
          onIdeasMutated={onIdeasMutated}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

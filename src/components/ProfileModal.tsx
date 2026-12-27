import { useEffect, useState } from 'react';
import { X, UserPlus, UserCheck, MessageSquare, Award, Loader2 } from 'lucide-react';
import { computeUserBadges, type Idea, type Language, type UserProfile } from '../lib/types';
import { t } from '../lib/i18n';
import { checkIsFollowing, fetchIdeasByAuthor, getProfile, toggleFollowUser } from '../services/ideasService';

interface ProfileModalProps {
  profileUid: string | null;
  currentUser: UserProfile | null;
  language: Language;
  onClose: () => void;
  onRequireAuth: () => void;
  onOpenIdea: (idea: Idea) => void;
  onMessageCreator: (profile: UserProfile) => void;
  onNotify: (msg: string) => void;
}

export function ProfileModal({
  profileUid,
  currentUser,
  language,
  onClose,
  onRequireAuth,
  onOpenIdea,
  onMessageCreator,
  onNotify,
}: ProfileModalProps) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [following, setFollowing] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!profileUid) return;
    setLoading(true);
    Promise.all([getProfile(profileUid), fetchIdeasByAuthor(profileUid)])
      .then(([p, list]) => {
        setProfile(p);
        setIdeas(list.filter((i) => i.status === 'active'));
      })
      .finally(() => setLoading(false));

    if (currentUser && currentUser.uid !== profileUid) {
      checkIsFollowing(currentUser.uid, profileUid).then(setFollowing);
    } else {
      setFollowing(false);
    }
  }, [profileUid, currentUser?.uid]);

  if (!profileUid) return null;

  const isMe = currentUser?.uid === profileUid;
  const totalLikes = ideas.reduce((s, i) => s + (i.likesCount || 0), 0);
  const badges = profile ? computeUserBadges(profile, totalLikes, 0).filter((b) => b.unlocked) : [];

  const handleFollow = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!profile) return;
    const next = await toggleFollowUser(currentUser, profile, following);
    setFollowing(next);
    setProfile({
      ...profile,
      followersCount: Math.max(0, profile.followersCount + (next ? 1 : -1)),
    });
    onNotify(next ? `Following @${profile.username}` : `Unfollowed @${profile.username}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Creator Profile</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto clean-scroll space-y-6">
          {loading || !profile ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading creator…
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xl font-semibold text-slate-700 dark:text-slate-200 overflow-hidden shrink-0">
                    {profile.photoUrl ? (
                      <img src={profile.photoUrl} alt={profile.fullName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : (
                      profile.fullName.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{profile.fullName}</h3>
                    <div className="text-xs text-slate-500">
                      @{profile.username} · {profile.followersCount} followers · {ideas.length} ideas
                    </div>
                  </div>
                </div>

                {!isMe && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleFollow}
                      className={`px-3.5 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 cursor-pointer ${
                        following
                          ? 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          : 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                      }`}
                    >
                      {following ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                      {following ? t(language, 'following') : t(language, 'follow')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentUser) onRequireAuth();
                        else {
                          onMessageCreator(profile);
                          onClose();
                        }
                      }}
                      className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {t(language, 'message')}
                    </button>
                  </div>
                )}
              </div>

              {profile.bio && (
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{profile.bio}</p>
              )}

              {badges.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
                  {badges.map((b) => (
                    <span key={b.id} className="inline-flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />
                      {b.title}
                    </span>
                  ))}
                </div>
              )}

              <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Published Ideas ({ideas.length})
                </h4>
                {ideas.length === 0 ? (
                  <p className="text-xs text-slate-500">No published ideas yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {ideas.map((idea) => (
                      <button
                        key={idea.id}
                        type="button"
                        onClick={() => {
                          onOpenIdea(idea);
                          onClose();
                        }}
                        className="w-full text-left py-3 hover:opacity-80 cursor-pointer"
                      >
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {idea.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {t(language, `cat_${idea.category}`)} · {idea.likesCount} likes · {idea.commentsCount} comments
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

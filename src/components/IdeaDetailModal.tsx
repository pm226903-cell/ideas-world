import { useEffect, useState, type FormEvent } from 'react';
import {
  X,
  Heart,
  Bookmark,
  Share2,
  Flag,
  Download,
  FileText,
  Edit3,
  Trash2,
  Send,
  UserPlus,
  UserCheck,
  MessageSquare,
  CornerDownRight,
  Loader2,
  Lightbulb,
} from 'lucide-react';
import {
  formatBytes,
  formatRelativeDate,
  type Idea,
  type IdeaComment,
  type Language,
  type UserProfile,
} from '../lib/types';
import { t } from '../lib/i18n';
import {
  addComment,
  checkIsFollowing,
  checkUserLike,
  deleteComment,
  deleteIdea,
  fetchComments,
  getProfile,
  recordAndDownloadAttachment,
  toggleFollowUser,
  toggleLikeIdea,
  toggleSaveIdea,
} from '../services/ideasService';

interface IdeaDetailModalProps {
  idea: Idea | null;
  currentUser: UserProfile | null;
  isAdmin: boolean;
  isSavedInitial: boolean;
  language: Language;
  onClose: () => void;
  onRequireAuth: () => void;
  onEditIdea: (idea: Idea) => void;
  onDeletedIdea: (ideaId: string) => void;
  onIdeaUpdated: (idea: Idea) => void;
  onToggleSavedState: (ideaId: string, saved: boolean) => void;
  onOpenAuthor: (uid: string) => void;
  onMessageAuthor: (profile: UserProfile) => void;
  onReport: (targetType: 'idea' | 'comment', targetId: string, targetTitle: string) => void;
  onNotify: (msg: string) => void;
}

export function IdeaDetailModal({
  idea,
  currentUser,
  isAdmin,
  isSavedInitial,
  language,
  onClose,
  onRequireAuth,
  onEditIdea,
  onDeletedIdea,
  onIdeaUpdated,
  onToggleSavedState,
  onOpenAuthor,
  onMessageAuthor,
  onReport,
  onNotify,
}: IdeaDetailModalProps) {
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(isSavedInitial);
  const [likesCount, setLikesCount] = useState(0);
  const [savesCount, setSavesCount] = useState(0);
  const [downloadsCount, setDownloadsCount] = useState(0);
  const [comments, setComments] = useState<IdeaComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [replyTo, setReplyTo] = useState<IdeaComment | null>(null);
  const [postingComment, setPostingComment] = useState(false);
  const [authorProfile, setAuthorProfile] = useState<UserProfile | null>(null);
  const [following, setFollowing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (!idea) return;
    setLikesCount(idea.likesCount);
    setSavesCount(idea.savesCount);
    setDownloadsCount(idea.downloadsCount);
    setSaved(isSavedInitial);
    setConfirmDelete(false);
    setImgFailed(false);
    setReplyTo(null);
    setNewComment('');

    if (idea.isPreview) {
      setComments([]);
      setLiked(false);
      setFollowing(false);
      setAuthorProfile(null);
      return;
    }

    setLoadingComments(true);
    fetchComments(idea.id)
      .then(setComments)
      .catch(() => setComments([]))
      .finally(() => setLoadingComments(false));

    getProfile(idea.authorId).then(setAuthorProfile).catch(() => setAuthorProfile(null));

    if (currentUser) {
      checkUserLike(idea.id, currentUser.uid).then(setLiked);
      if (currentUser.uid !== idea.authorId) {
        checkIsFollowing(currentUser.uid, idea.authorId).then(setFollowing);
      }
    } else {
      setLiked(false);
      setFollowing(false);
    }
  }, [idea?.id, currentUser?.uid, isSavedInitial]);

  if (!idea) return null;

  const isOwner = !!currentUser && currentUser.uid === idea.authorId;
  const canModerate = isOwner || isAdmin;

  const handleLike = async () => {
    if (idea.isPreview) {
      onNotify('Publish sample ideas or sign in to interact with live ideas.');
      return;
    }
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const next = await toggleLikeIdea(idea, currentUser, liked);
    setLiked(next);
    const updatedCount = Math.max(0, likesCount + (next ? 1 : -1));
    setLikesCount(updatedCount);
    onIdeaUpdated({ ...idea, likesCount: updatedCount });
  };

  const handleSave = async () => {
    if (idea.isPreview) {
      onNotify('Publish sample ideas or sign in to save live ideas.');
      return;
    }
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const next = await toggleSaveIdea(idea, currentUser, saved);
    setSaved(next);
    const updatedCount = Math.max(0, savesCount + (next ? 1 : -1));
    setSavesCount(updatedCount);
    onToggleSavedState(idea.id, next);
    onIdeaUpdated({ ...idea, savesCount: updatedCount });
    onNotify(next ? 'Idea saved to your dashboard.' : 'Removed from saved ideas.');
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?idea=${encodeURIComponent(idea.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: idea.title, text: idea.description.slice(0, 120), url: shareUrl });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      onNotify('Link copied to clipboard.');
    } catch {
      onNotify('Unable to copy link automatically.');
    }
  };

  const handleFollow = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!authorProfile) return;
    const next = await toggleFollowUser(currentUser, authorProfile, following);
    setFollowing(next);
    onNotify(next ? `Following @${authorProfile.username}` : `Unfollowed @${authorProfile.username}`);
  };

  const handlePostComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    if (idea.isPreview) {
      onNotify('Sign in and publish live ideas to post comments.');
      return;
    }
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setPostingComment(true);
    try {
      const created = await addComment({
        idea,
        author: currentUser,
        content: newComment,
        parentCommentId: replyTo?.id,
        replyToAuthorId: replyTo?.authorId,
      });
      setComments((prev) => [...prev, created]);
      setNewComment('');
      setReplyTo(null);
      onIdeaUpdated({ ...idea, commentsCount: idea.commentsCount + 1 });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (comment: IdeaComment) => {
    await deleteComment(idea.id, comment.id);
    setComments((prev) => prev.filter((c) => c.id !== comment.id));
    onIdeaUpdated({ ...idea, commentsCount: Math.max(0, idea.commentsCount - 1) });
  };

  const handleDeleteIdea = async () => {
    await deleteIdea(idea, isOwner);
    onDeletedIdea(idea.id);
    onClose();
    onNotify('Idea deleted.');
  };

  const rootComments = comments.filter((c) => !c.parentCommentId);
  const repliesByParent = comments.reduce<Record<string, IdeaComment[]>>((acc, c) => {
    if (c.parentCommentId) {
      acc[c.parentCommentId] = acc[c.parentCommentId] || [];
      acc[c.parentCommentId].push(c);
    }
    return acc;
  }, {});

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 md:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Sticky top control bar */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
            <span className="font-medium text-[#1D4ED8] dark:text-blue-400">
              {t(language, `cat_${idea.category}`)}
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{formatRelativeDate(idea.createdAt)}</span>
            {idea.isPreview && (
              <>
                <span className="mx-2" aria-hidden="true">·</span>
                <span>Showcase preview</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {canModerate && !idea.isPreview && (
              <>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => onEditIdea(idea)}
                    className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    title={t(language, 'edit')}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmDelete((prev) => !prev)}
                  className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  title={t(language, 'delete')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close idea details"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto clean-scroll">
          {confirmDelete && (
            <div className="px-6 py-3 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900/60 flex items-center justify-between gap-4 text-xs">
              <span className="text-red-800 dark:text-red-200 font-medium">
                Permanently delete this idea and its attachments?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-white/60 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteIdea}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700 cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          )}

          {/* Hero media */}
          {idea.coverImageUrl && !imgFailed ? (
            <div className="w-full aspect-[16/9] bg-slate-100 dark:bg-slate-900 overflow-hidden">
              <img
                src={idea.coverImageUrl}
                alt={idea.title}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="w-full h-44 bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-slate-900 dark:to-slate-800 flex items-center justify-center">
              <Lightbulb className="w-8 h-8 text-[#1D4ED8]/70" />
            </div>
          )}

          <div className="p-6 md:p-8 space-y-6">
            <div>
              <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                {idea.title}
              </h2>

              {idea.tags && idea.tags.length > 0 && (
                <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  {idea.tags.join(' · ')}
                </div>
              )}
            </div>

            {/* Creator Bar */}
            <div className="py-4 border-y border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => !idea.isPreview && onOpenAuthor(idea.authorId)}
                className="flex items-center gap-3 text-left cursor-pointer hover:opacity-85"
              >
                <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-sm font-semibold text-slate-700 dark:text-slate-200 overflow-hidden shrink-0">
                  {idea.authorPhotoUrl ? (
                    <img
                      src={idea.authorPhotoUrl}
                      alt={idea.authorName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    idea.authorName.slice(0, 1).toUpperCase()
                  )}
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {idea.authorName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    @{idea.authorUsername}
                  </div>
                </div>
              </button>

              {!idea.isPreview && !isOwner && authorProfile && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleFollow}
                    className={`px-3.5 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      following
                        ? 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        : 'border-[#1D4ED8] bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                    }`}
                  >
                    {following ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                    {following ? t(language, 'following') : t(language, 'follow')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) onRequireAuth();
                      else onMessageAuthor(authorProfile);
                    }}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {t(language, 'message')}
                  </button>
                </div>
              )}
            </div>

            {/* Body Prose */}
            <div className="text-[15px] leading-[1.75] text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-w-[70ch]">
              {idea.description}
            </div>

            {/* Attachments */}
            {idea.attachments && idea.attachments.length > 0 && (
              <div className="pt-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                  {t(language, 'attachments')} ({idea.attachments.length})
                </h3>
                <ul className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {idea.attachments.map((att, idx) => (
                    <li key={`${att.name}-${idx}`} className="px-4 py-3 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <FileText className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {att.name}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums">
                            {formatBytes(att.size)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await recordAndDownloadAttachment(idea.id, att, !!currentUser);
                          setDownloadsCount((d) => d + 1);
                          onIdeaUpdated({ ...idea, downloadsCount: downloadsCount + 1 });
                        }}
                        className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {t(language, 'download')}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Action bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleLike}
                  className={`px-4 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums ${
                    liked
                      ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                  {liked ? t(language, 'liked') : t(language, 'like')} · {likesCount}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className={`px-4 py-2 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums ${
                    saved
                      ? 'border-[#1D4ED8]/40 bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-blue-400'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
                  {saved ? t(language, 'saved') : t(language, 'save')} · {savesCount}
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {t(language, 'share')}
                </button>
              </div>

              {!idea.isPreview && (
                <button
                  type="button"
                  onClick={() => {
                    if (!currentUser) onRequireAuth();
                    else onReport('idea', idea.id, idea.title);
                  }}
                  className="px-3 py-2 text-xs text-slate-500 hover:text-red-600 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  {t(language, 'report')}
                </button>
              )}
            </div>

            {/* Comments & Replies */}
            <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t(language, 'comments')} ({comments.length})
              </h3>

              <form onSubmit={handlePostComment} className="space-y-2">
                {replyTo && (
                  <div className="flex items-center justify-between text-xs text-[#1D4ED8] dark:text-blue-400">
                    <span>Replying to @{replyTo.authorUsername}</span>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      className="hover:underline cursor-pointer"
                    >
                      Cancel reply
                    </button>
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={1500}
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder={t(language, 'writeComment')}
                    className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  />
                  <button
                    type="submit"
                    disabled={postingComment || !newComment.trim()}
                    className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {postingComment ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    {t(language, 'post')}
                  </button>
                </div>
              </form>

              {loadingComments ? (
                <div className="py-4 text-xs text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading comments…
                </div>
              ) : rootComments.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                  No comments yet. Share a constructive thought or suggestion.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rootComments.map((comment) => {
                    const replies = repliesByParent[comment.id] || [];
                    const canDel = !!currentUser && (currentUser.uid === comment.authorId || isAdmin);
                    return (
                      <div key={comment.id} className="py-4 space-y-3">
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {comment.authorName}
                              </span>
                              <span className="mx-1.5 text-slate-400">@{comment.authorUsername}</span>
                              <span className="text-slate-400">· {formatRelativeDate(comment.createdAt)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setReplyTo(comment)}
                                className="text-slate-500 hover:text-[#1D4ED8] cursor-pointer"
                              >
                                {t(language, 'reply')}
                              </button>
                              {canDel && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(comment)}
                                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  {t(language, 'delete')}
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                            {comment.content}
                          </p>
                        </div>

                        {replies.length > 0 && (
                          <div className="pl-6 space-y-2.5 border-l border-slate-200 dark:border-slate-800">
                            {replies.map((rep) => (
                              <div key={rep.id} className="text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5">
                                    <CornerDownRight className="w-3 h-3 text-slate-400" />
                                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                                      {rep.authorName}
                                    </span>
                                    <span className="text-slate-400">· {formatRelativeDate(rep.createdAt)}</span>
                                  </div>
                                  {!!currentUser && (currentUser.uid === rep.authorId || isAdmin) && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteComment(rep)}
                                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                                    >
                                      {t(language, 'delete')}
                                    </button>
                                  )}
                                </div>
                                <p className="mt-1 pl-4 text-sm text-slate-700 dark:text-slate-300">
                                  {rep.content}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

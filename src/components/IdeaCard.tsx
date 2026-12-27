import { useState } from 'react';
import { Heart, MessageSquare, Bookmark, Paperclip, Lightbulb } from 'lucide-react';
import { formatRelativeDate, type Idea, type Language } from '../lib/types';
import { t } from '../lib/i18n';

interface IdeaCardProps {
  idea: Idea;
  language: Language;
  onOpen: (idea: Idea) => void;
  onOpenAuthor: (uid: string) => void;
  featured?: boolean;
}

export function IdeaCard({ idea, language, onOpen, onOpenAuthor, featured = false }: IdeaCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const categoryLabel = t(language, `cat_${idea.category}`);
  const excerpt = idea.description.replace(/\n+/g, ' ').slice(0, featured ? 185 : 135);

  return (
    <article
      className={`group bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col transition-colors hover:border-slate-300 dark:hover:border-slate-700 ${
        featured ? 'md:flex-row' : ''
      }`}
    >
      {/* Cover image or clean typographic fallback */}
      <button
        type="button"
        onClick={() => onOpen(idea)}
        className={`relative block overflow-hidden bg-slate-100 dark:bg-slate-900 shrink-0 text-left cursor-pointer ${
          featured ? 'md:w-[46%] aspect-[4/3] md:aspect-auto' : 'w-full aspect-[4/3]'
        }`}
      >
        {idea.coverImageUrl && !imgFailed ? (
          <img
            src={idea.coverImageUrl}
            alt={idea.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full min-h-[180px] flex flex-col justify-between p-6 bg-gradient-to-br from-slate-100 to-slate-200/70 dark:from-slate-900 dark:to-slate-800/80">
            <Lightbulb className="w-6 h-6 text-[#1D4ED8] dark:text-blue-400" />
            <p className="font-serif text-lg text-slate-700 dark:text-slate-200 line-clamp-2">
              {idea.title}
            </p>
          </div>
        )}
      </button>

      {/* Content */}
      <div className={`p-5 md:p-6 flex flex-col flex-1 min-w-0 ${featured ? 'justify-between' : ''}`}>
        <div>
          {/* Unboxed quiet metadata line */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-2.5">
            <span className="font-medium text-[#1D4ED8] dark:text-blue-400">{categoryLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeDate(idea.createdAt)}</span>
            {idea.attachments?.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Paperclip className="w-3 h-3" />
                  <span className="tabular-nums">{idea.attachments.length}</span>
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpen(idea)}
            className="text-left block w-full cursor-pointer"
          >
            <h3
              className={`font-semibold text-slate-900 dark:text-slate-100 group-hover:text-[#1D4ED8] dark:group-hover:text-blue-400 transition-colors leading-snug ${
                featured ? 'text-xl md:text-2xl' : 'text-[17px]'
              }`}
            >
              {idea.title}
            </h3>
          </button>

          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-3">
            {excerpt}
            {idea.description.length > excerpt.length ? '…' : ''}
          </p>

          {idea.tags && idea.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-500">
              {idea.tags.slice(0, 4).map((tag, idx) => (
                <span key={tag}>
                  {idx > 0 && <span className="mr-2" aria-hidden="true">·</span>}
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Author & tabular engagement footer */}
        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => !idea.isPreview && onOpenAuthor(idea.authorId)}
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer hover:opacity-80 transition-opacity"
          >
            <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-semibold flex items-center justify-center shrink-0 overflow-hidden">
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
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
              {idea.authorName}
            </span>
          </button>

          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            <span className="inline-flex items-center gap-1" title={t(language, 'like')}>
              <Heart className="w-3.5 h-3.5" />
              {idea.likesCount}
            </span>
            <span className="inline-flex items-center gap-1" title={t(language, 'comments')}>
              <MessageSquare className="w-3.5 h-3.5" />
              {idea.commentsCount}
            </span>
            <span className="inline-flex items-center gap-1" title={t(language, 'save')}>
              <Bookmark className="w-3.5 h-3.5" />
              {idea.savesCount}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

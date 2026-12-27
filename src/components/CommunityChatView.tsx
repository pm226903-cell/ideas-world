import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send, Trash2, Flag, Loader2, MessageCircle } from 'lucide-react';
import { formatRelativeDate, type ChatMessage, type Language, type UserProfile } from '../lib/types';
import { t } from '../lib/i18n';
import { deleteCommunityMessage, sendCommunityMessage, subscribeCommunityChat } from '../services/ideasService';

interface CommunityChatViewProps {
  currentUser: UserProfile | null;
  isAdmin: boolean;
  language: Language;
  onRequireAuth: () => void;
  onOpenAuthor: (uid: string) => void;
  onReport: (targetId: string, targetTitle: string) => void;
  onNotify: (msg: string) => void;
}

export function CommunityChatView({
  currentUser,
  isAdmin,
  language,
  onRequireAuth,
  onOpenAuthor,
  onReport,
  onNotify,
}: CommunityChatViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!currentUser) {
      setMessages([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const unsub = subscribeCommunityChat(
      (data) => {
        setMessages(data);
        setLoading(false);
      },
      (err) => {
        setError(err.message || 'Unable to connect to community chat.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [currentUser?.uid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!draft.trim()) return;
    setSending(true);
    try {
      await sendCommunityMessage(currentUser, draft);
      setDraft('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {t(language, 'communityTitle')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
          {t(language, 'communitySubtitle')}
        </p>
      </div>

      {!currentUser ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
          <MessageCircle className="w-8 h-8 text-[#1D4ED8] mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Sign in to join the global discussion
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Community chat is available to verified IDEAS WORLD members to keep conversations respectful and collaborative.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
          >
            {t(language, 'signIn')}
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col h-[560px]">
          <div className="flex-1 overflow-y-auto clean-scroll p-5 space-y-4">
            {loading ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading messages…
              </div>
            ) : error ? (
              <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-sm text-slate-500 dark:text-slate-400">
                No messages yet. Start the conversation below.
              </div>
            ) : (
              messages.map((msg) => {
                const mine = msg.authorId === currentUser.uid;
                const canDel = mine || isAdmin;
                return (
                  <div key={msg.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mb-1 px-1">
                      <button
                        type="button"
                        onClick={() => onOpenAuthor(msg.authorId)}
                        className="font-medium text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
                      >
                        {msg.authorName}
                      </button>
                      <span>· {formatRelativeDate(msg.createdAt)}</span>
                      {!mine && (
                        <button
                          type="button"
                          onClick={() => onReport(msg.id, msg.content.slice(0, 60))}
                          className="hover:text-red-600 cursor-pointer"
                          title={t(language, 'report')}
                        >
                          <Flag className="w-3 h-3" />
                        </button>
                      )}
                      {canDel && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteCommunityMessage(msg.id);
                          }}
                          className="hover:text-red-600 cursor-pointer"
                          title={t(language, 'delete')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <div
                      className={`max-w-[82%] px-4 py-2.5 rounded-xl text-sm leading-relaxed whitespace-pre-wrap break-words ${
                        mine
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              maxLength={1000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Share a question, feedback, or project update with the community…"
              className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

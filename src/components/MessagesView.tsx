import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send, ShieldBan, ShieldCheck, Loader2, MessageSquare } from 'lucide-react';
import {
  formatRelativeDate,
  type Conversation,
  type DirectMessage,
  type Language,
  type UserProfile,
} from '../lib/types';
import { t } from '../lib/i18n';
import {
  fetchAllProfiles,
  fetchMyConversations,
  getOrCreateConversation,
  sendDirectMessage,
  subscribeDirectMessages,
  toggleBlockedUser,
} from '../services/ideasService';

interface MessagesViewProps {
  currentUser: UserProfile | null;
  blockedUserIds: string[];
  initialPeer: UserProfile | null;
  language: Language;
  onRequireAuth: () => void;
  onBlockedChange: (nextIds: string[]) => void;
  onNotify: (msg: string) => void;
}

export function MessagesView({
  currentUser,
  blockedUserIds,
  initialPeer,
  language,
  onRequireAuth,
  onBlockedChange,
  onNotify,
}: MessagesViewProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [creators, setCreators] = useState<UserProfile[]>([]);
  const [activeConvo, setActiveConvo] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!currentUser) {
      setConversations([]);
      setCreators([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([fetchMyConversations(currentUser.uid), fetchAllProfiles()])
      .then(async ([convos, allProfiles]) => {
        setConversations(convos);
        setCreators(allProfiles.filter((p) => p.uid !== currentUser.uid));

        if (initialPeer && initialPeer.uid !== currentUser.uid) {
          const started = await getOrCreateConversation(currentUser, initialPeer);
          setActiveConvo(started);
          setConversations((prev) => (prev.some((c) => c.id === started.id) ? prev : [started, ...prev]));
        } else if (convos.length > 0 && !activeConvo) {
          setActiveConvo(convos[0]);
        }
      })
      .catch(() => {
        // Handled silently in UI
      })
      .finally(() => setLoading(false));
  }, [currentUser?.uid, initialPeer?.uid]);

  useEffect(() => {
    if (!activeConvo || !currentUser) {
      setMessages([]);
      return;
    }
    const unsub = subscribeDirectMessages(
      activeConvo.id,
      setMessages,
      (err) => console.error('DM listener error:', err)
    );
    return () => unsub();
  }, [activeConvo?.id, currentUser?.uid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!currentUser) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {t(language, 'messagesTitle')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
            {t(language, 'messagesSubtitle')}
          </p>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
          <MessageSquare className="w-8 h-8 text-[#1D4ED8] mx-auto" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Private messaging requires sign in
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Only the two participants in a conversation can read or send messages. You can block anyone at any time.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
          >
            {t(language, 'signIn')}
          </button>
        </div>
      </div>
    );
  }

  const peerUid = activeConvo?.participantIds.find((id) => id !== currentUser.uid) || '';
  const peerName = activeConvo ? activeConvo.participantNames[peerUid] || 'Creator' : '';
  const isPeerBlocked = !!peerUid && blockedUserIds.includes(peerUid);

  const handleStartWith = async (peer: UserProfile) => {
    try {
      const convo = await getOrCreateConversation(currentUser, peer);
      setActiveConvo(convo);
      setConversations((prev) => (prev.some((c) => c.id === convo.id) ? prev : [convo, ...prev]));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to start conversation.');
    }
  };

  const handleToggleBlock = async () => {
    if (!peerUid) return;
    const next = await toggleBlockedUser(currentUser.uid, peerUid, !isPeerBlocked);
    onBlockedChange(next);
    onNotify(!isPeerBlocked ? `Blocked ${peerName}.` : `Unblocked ${peerName}.`);
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeConvo || !draft.trim() || isPeerBlocked) return;
    setSending(true);
    try {
      await sendDirectMessage(activeConvo.id, currentUser, draft);
      setDraft('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {t(language, 'messagesTitle')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
          {t(language, 'messagesSubtitle')}
        </p>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[580px]">
        {/* Sidebar */}
        <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Conversations
            </div>
          </div>

          <div className="flex-1 overflow-y-auto clean-scroll divide-y divide-slate-100 dark:divide-slate-800/80">
            {loading ? (
              <div className="p-4 text-xs text-slate-500 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
                No conversations yet. Pick a creator below to say hello.
              </div>
            ) : (
              conversations.map((c) => {
                const other = c.participantIds.find((id) => id !== currentUser.uid) || '';
                const name = c.participantNames[other] || 'Creator';
                const active = activeConvo?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveConvo(c)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                      active ? 'bg-slate-100 dark:bg-slate-800/70' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {c.lastMessage}
                    </div>
                  </button>
                );
              })
            )}

            {creators.length > 0 && (
              <div className="p-4 space-y-2">
                <div className="text-[11px] font-medium text-slate-400">Start new chat</div>
                {creators.slice(0, 6).map((p) => (
                  <button
                    key={p.uid}
                    type="button"
                    onClick={() => handleStartWith(p)}
                    className="w-full text-left py-1.5 text-xs text-slate-700 dark:text-slate-300 hover:text-[#1D4ED8] dark:hover:text-blue-400 truncate cursor-pointer"
                  >
                    {p.fullName} · @{p.username}
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Thread */}
        <section className="md:col-span-8 flex flex-col overflow-hidden">
          {!activeConvo ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 p-6 text-center">
              Select a conversation or choose a creator to start messaging privately.
            </div>
          ) : (
            <>
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {peerName}
                  </div>
                  <div className="text-xs text-slate-500">
                    @{activeConvo.participantUsernames[peerUid] || 'creator'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleBlock}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isPeerBlocked ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldBan className="w-3.5 h-3.5" />}
                  {isPeerBlocked ? 'Unblock' : 'Block'}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto clean-scroll p-5 space-y-3">
                {messages.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-8">
                    No messages yet in this private thread.
                  </p>
                ) : (
                  messages.map((m) => {
                    const mine = m.senderId === currentUser.uid;
                    return (
                      <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                        <div className="text-[11px] text-slate-400 mb-1">
                          {formatRelativeDate(m.createdAt)}
                        </div>
                        <div
                          className={`max-w-[80%] px-4 py-2.5 rounded-xl text-sm whitespace-pre-wrap break-words ${
                            mine
                              ? 'bg-[#1D4ED8] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {m.content}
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
                  maxLength={1500}
                  disabled={isPeerBlocked}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={isPeerBlocked ? 'Unblock this user to resume messaging' : 'Write a private message…'}
                  className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim() || isPeerBlocked}
                  className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

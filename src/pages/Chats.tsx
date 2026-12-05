import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  blockChatUser,
  markChatDelivered,
  markChatRead,
  resolvePeerPublicKey,
  sendEncryptedChatMessage,
  subscribeToBlockedStatus,
  subscribeToChatMessages,
  subscribeToChatMeta,
  subscribeToUserChats,
  unblockChatUser,
  type ChatItem as Chat,
  type ChatMeta,
  type EncryptedChatMessage,
} from '@/lib/marketplaceStore';
import {
  decryptMessage,
  deriveChatAesKey,
  ensureUserE2EEKeys,
} from '@/lib/e2ee';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  History,
  Loader2,
  Lock,
  MessageSquare,
  Send,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { toast } from 'sonner';

interface DecryptedMessage {
  id: string;
  sender_id: string;
  text: string;
  created_at: string;
}

function formatDayLabel(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((today - target) / 86400_000);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Chats() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialChatId = searchParams.get('chatId');

  const [chats, setChats] = useState<Chat[]>([]);
  const [chatPreviews, setChatPreviews] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [chatMeta, setChatMeta] = useState<ChatMeta>({});
  const [messages, setMessages] = useState<DecryptedMessage[]>([]);
  const [messageLimit, setMessageLimit] = useState(40);
  const [e2eeReady, setE2eeReady] = useState(false);

  const [blockedUsersStatus, setBlockedUsersStatus] = useState({
    blockedByMe: false,
    blockedByPeer: false,
  });
  const [blockingAction, setBlockingAction] = useState(false);

  const activeUid = session?.user.id || '';
  const activePeerId = selectedChat?.other_user?.id || '';
  const blockedByMe =
    blockedUsersStatus.blockedByMe || Boolean(activeUid && chatMeta.blocked_by?.[activeUid]);
  const blockedByPeer =
    blockedUsersStatus.blockedByPeer || Boolean(activePeerId && chatMeta.blocked_by?.[activePeerId]);

  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Real-time chat inbox subscription + automatic delivery receipt
  useEffect(() => {
    const uid = session?.user.id;
    if (!uid) {
      setChats([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setDbError(null);

    const unsubscribe = subscribeToUserChats(
      uid,
      (list) => {
        setChats(list);
        setLoading(false);
        for (const c of list) {
          if (c.last_message_sender && c.last_message_sender !== uid) {
            void markChatDelivered(c, uid);
          }
        }
        if (initialChatId) {
          const matched = list.find((c) => c.id === initialChatId);
          if (matched) setSelectedChat(matched);
        }
      },
      (err) => {
        setDbError(err.message);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [session?.user.id, initialChatId]);

  // Keep selectedChat read status synced when fresh chat updates arrive
  useEffect(() => {
    if (!selectedChat || !session?.user.id) return;
    const fresh = chats.find((c) => c.id === selectedChat.id);
    if (fresh) {
      void markChatRead(fresh, session.user.id);
    }
  }, [chats, selectedChat?.id, session?.user.id]);

  // Decrypt last_message preview for chat list items
  useEffect(() => {
    const uid = session?.user.id;
    if (!uid || chats.length === 0) return;

    let cancelled = false;
    (async () => {
      const updates: Record<string, string> = {};
      for (const chat of chats) {
        if (!chat.last_message_ct || !chat.last_message_iv || !chat.last_message_sender) {
          continue;
        }
        try {
          const peerKey = await resolvePeerPublicKey(chat, uid);
          if (!peerKey) {
            updates[chat.id] = 'End-to-end encrypted message';
            continue;
          }
          const aesKey = await deriveChatAesKey(uid, peerKey.publicJwk, chat.id);
          const dec = await decryptMessage(aesKey, {
            ciphertext: chat.last_message_ct,
            iv: chat.last_message_iv,
            sha256: chat.last_message_sha256,
            sender_id: chat.last_message_sender,
            created_at: chat.updated_at,
          });
          updates[chat.id] = dec.text;
        } catch {
          updates[chat.id] = 'End-to-end encrypted message';
        }
      }
      if (!cancelled) {
        setChatPreviews((prev) => ({ ...prev, ...updates }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [chats, session?.user.id]);

  // Subscribe to real-time block status from /blocked_users
  useEffect(() => {
    const uid = session?.user.id;
    const peerId = selectedChat?.other_user?.id;
    if (!uid || !peerId) {
      setBlockedUsersStatus({ blockedByMe: false, blockedByPeer: false });
      return;
    }

    const unsubscribe = subscribeToBlockedStatus(uid, peerId, (status) => {
      setBlockedUsersStatus(status);
    });

    return () => unsubscribe();
  }, [selectedChat?.id, selectedChat?.other_user?.id, session?.user.id]);

  // Subscribe to chat_meta for real-time delivery/read receipts & block state
  useEffect(() => {
    const uid = session?.user.id;
    if (!selectedChat || !uid) return;

    const unsubscribe = subscribeToChatMeta(
      selectedChat.id,
      (meta) => {
        setChatMeta(meta);
      },
      () => {
        // Ignore transient meta errors
      }
    );

    return () => unsubscribe();
  }, [selectedChat?.id, session?.user.id]);

  // Subscribe & decrypt messages for the active conversation
  useEffect(() => {
    const uid = session?.user.id;
    if (!selectedChat || !uid) return;

    let cancelled = false;
    let activeAesKey: CryptoKey | null = null;

    setE2eeReady(false);
    void markChatRead(selectedChat, uid);

    const initKeys = async () => {
      try {
        await ensureUserE2EEKeys(uid);
        const peerKey = await resolvePeerPublicKey(selectedChat, uid);

        if (!peerKey) {
          if (!cancelled) setE2eeReady(false);
          return null;
        }

        const aesKey = await deriveChatAesKey(uid, peerKey.publicJwk, selectedChat.id);
        if (!cancelled) setE2eeReady(true);
        return aesKey;
      } catch {
        return null;
      }
    };

    const keyPromise = initKeys().then((k) => {
      activeAesKey = k;
      return k;
    });

    const unsubscribe = subscribeToChatMessages(
      selectedChat.id,
      messageLimit,
      async (encryptedList: EncryptedChatMessage[]) => {
        const aesKey = activeAesKey || (await keyPromise);
        if (!aesKey) {
          if (!cancelled) {
            setMessages(
              encryptedList.map((m) => ({
                id: m.id,
                sender_id: m.sender_id,
                text: '[Waiting for recipient encryption key]',
                created_at: m.created_at,
              }))
            );
          }
          return;
        }

        const decrypted = await Promise.all(
          encryptedList.map(async (m) => {
            const res = await decryptMessage(aesKey, m);
            return {
              id: m.id,
              sender_id: m.sender_id,
              text: res.text,
              created_at: m.created_at,
            };
          })
        );

        if (!cancelled) {
          setMessages(decrypted);
          if (encryptedList.some((m) => m.sender_id !== uid)) {
            void markChatRead(selectedChat, uid);
          }
        }
      },
      (err) => {
        if (!cancelled) toast.error(err.message);
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [selectedChat, messageLimit, session?.user.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || !selectedChat || !session?.user.id || sending) return;

    const text = messageText.trim();
    setSending(true);
    try {
      await sendEncryptedChatMessage(selectedChat, session.user.id, text);
      setMessageText('');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleToggleBlock = async () => {
    const uid = session?.user.id;
    const peerId = selectedChat?.other_user?.id;
    const peerName = selectedChat?.other_user?.name || 'this user';
    if (!uid || !peerId || !selectedChat || blockingAction) return;

    if (!blockedByMe) {
      if (!window.confirm(`Block ${peerName}? Blocked contacts will no longer be able to send you messages.`)) {
        return;
      }
    }

    setBlockingAction(true);
    try {
      if (blockedByMe) {
        await unblockChatUser(uid, peerId, selectedChat.id);
        setBlockedUsersStatus((prev) => ({ ...prev, blockedByMe: false }));
        setChatMeta((prev) => {
          const nextBlocked = { ...(prev.blocked_by || {}) };
          delete nextBlocked[uid];
          return { ...prev, blocked_by: nextBlocked };
        });
        toast.success(`Unblocked ${peerName}`);
      } else {
        await blockChatUser(uid, peerId, selectedChat.id);
        setBlockedUsersStatus((prev) => ({ ...prev, blockedByMe: true }));
        setChatMeta((prev) => ({
          ...prev,
          blocked_by: { ...(prev.blocked_by || {}), [uid]: true },
        }));
        toast.success(`Blocked ${peerName}`);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update block status');
    } finally {
      setBlockingAction(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-24">
        <Loader2 className="w-8 h-8 animate-spin text-white" />
      </div>
    );
  }

  if (selectedChat) {
    const peerId = selectedChat.other_user?.id || '';
    const peerReceipts = chatMeta.receipts?.[peerId];
    const peerDeliveredAt = peerReceipts?.delivered_at || '';
    const peerReadAt = peerReceipts?.read_at || '';

    const renderTick = (createdAt: string) => {
      if (peerReadAt && createdAt <= peerReadAt) {
        return (
          <span title="Read" className="inline-flex">
            <CheckCheck className="w-3.5 h-3.5 text-sky-500 shrink-0" />
          </span>
        );
      }
      if (peerDeliveredAt && createdAt <= peerDeliveredAt) {
        return (
          <span title="Delivered" className="inline-flex">
            <CheckCheck className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          </span>
        );
      }
      return (
        <span title="Sent" className="inline-flex">
          <Check className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
        </span>
      );
    };

    return (
      <div className="max-w-3xl mx-auto luxury-surface rounded-3xl p-5 flex flex-col h-[calc(100vh-12rem)] min-h-[500px]">
        {/* Chat Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => {
                setSelectedChat(null);
                setMessages([]);
                setMessageLimit(40);
                setChatMeta({});
                setBlockedUsersStatus({ blockedByMe: false, blockedByPeer: false });
              }}
              className="luxury-pill w-8 h-8 rounded-xl flex items-center justify-center text-zinc-400 hover:text-white shrink-0"
              aria-label="Back to chat list"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-white to-zinc-200 text-black flex items-center justify-center font-bold text-sm shrink-0 shadow-sm">
              {selectedChat.other_user?.name.charAt(0) || 'U'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-semibold text-white text-sm tracking-tight truncate">
                  {selectedChat.other_user?.name || 'Campus Peer'}
                </h2>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              </div>
              <p className="text-[11px] text-zinc-400 font-mono truncate">
                {selectedChat.listing_title || 'Verified Campus Exchange'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-mono text-emerald-300">
              <Lock className="w-3 h-3" />
              <span>E2E Encrypted</span>
            </span>

            <button
              type="button"
              onClick={handleToggleBlock}
              disabled={blockingAction}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                blockedByMe
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                  : 'luxury-pill text-zinc-400 hover:text-red-400'
              }`}
              title={blockedByMe ? 'Unblock user' : 'Block user'}
            >
              {blockedByMe ? <ShieldOff className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
              <span>{blockedByMe ? 'Unblock' : 'Block'}</span>
            </button>
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto py-4 space-y-3 px-1">
          <div className="flex flex-col items-center gap-2 my-2">
            <span className="text-[11px] text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-center max-w-md">
              <Lock className="w-3 h-3 shrink-0" />
              <span>Messages are E2E encrypted. No one outside of this chat can read them.</span>
            </span>

            {messages.length >= messageLimit && (
              <button
                type="button"
                onClick={() => setMessageLimit((prev) => prev + 40)}
                className="text-[11px] font-mono text-zinc-400 hover:text-white inline-flex items-center gap-1.5 px-3 py-1 rounded-lg luxury-inset-sm"
              >
                <History className="w-3 h-3" />
                <span>Load older messages</span>
              </button>
            )}
          </div>

          {!e2eeReady && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200 text-center">
              Waiting for the other student to sign in once to activate E2E encrypted chat.
            </div>
          )}

          {messages.length === 0 ? (
            <p className="text-center text-xs text-zinc-500 py-10">
              No messages yet. Say hi below to coordinate your campus meetup.
            </p>
          ) : (
            messages.map((msg, idx) => {
              const isMe = msg.sender_id === session?.user.id;
              const prevMsg = idx > 0 ? messages[idx - 1] : null;
              const dayLabel = formatDayLabel(msg.created_at);
              const showDayDivider = !prevMsg || formatDayLabel(prevMsg.created_at) !== dayLabel;

              return (
                <div key={msg.id} className="space-y-3">
                  {showDayDivider && (
                    <div className="flex justify-center my-2">
                      <span className="font-mono text-[10px] text-zinc-400 luxury-inset-sm px-2.5 py-0.5 rounded-full">
                        {dayLabel}
                      </span>
                    </div>
                  )}

                  <div className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-xs leading-relaxed tracking-tight ${
                        isMe
                          ? 'bg-gradient-to-b from-white to-zinc-100 text-black font-medium rounded-tr-sm shadow-sm'
                          : 'luxury-surface text-zinc-200 rounded-tl-sm border border-white/[0.08]'
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      <div
                        className={`flex items-center gap-1 font-mono text-[9px] mt-1 tabular-nums ${
                          isMe ? 'text-zinc-600 justify-end' : 'text-zinc-500'
                        }`}
                      >
                        <span>
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isMe && renderTick(msg.created_at)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Message Input or Blocked Notice */}
        {blockedByMe ? (
          <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-3 px-2 py-2">
            <p className="text-xs text-zinc-400">
              You blocked this contact. Unblock to send messages.
            </p>
            <button
              type="button"
              onClick={handleToggleBlock}
              disabled={blockingAction}
              className="px-3.5 py-1.5 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors shrink-0"
            >
              Unblock
            </button>
          </div>
        ) : blockedByPeer ? (
          <div className="pt-3 border-t border-white/[0.08] text-center py-2">
            <p className="text-xs text-zinc-500">
              You cannot send messages to this contact right now.
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSendMessage}
            className="pt-3 border-t border-white/[0.08] flex items-center gap-2"
          >
            <input
              type="text"
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder={
                e2eeReady
                  ? 'Type a message...'
                  : 'Waiting for recipient E2E encryption...'
              }
              disabled={!e2eeReady}
              className="flex-1 luxury-inset-sm rounded-xl px-4 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/[0.3] tracking-tight disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={sending || !messageText.trim() || !e2eeReady}
              className="luxury-btn-white px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <span>Send</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-20">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Campus Messages</h1>
          <p className="text-xs text-zinc-400 mt-1 tracking-tight">
            Private peer conversations for campus hand-offs.
          </p>
        </div>
        <span className="luxury-pill px-3 py-1 rounded-full text-[10px] font-mono text-emerald-300 inline-flex items-center gap-1.5 shrink-0">
          <Lock className="w-3 h-3" />
          <span>E2E Encrypted</span>
        </span>
      </div>

      {dbError ? (
        <div className="luxury-surface rounded-3xl p-8 text-center space-y-3 border border-amber-500/20">
          <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
          <h2 className="text-base font-semibold text-white">Realtime Database Rules Required</h2>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">{dbError}</p>
        </div>
      ) : chats.length > 0 ? (
        <div className="luxury-surface rounded-3xl p-5 space-y-3">
          {chats.map((chat) => {
            const unread = chat.unread_count || 0;
            return (
              <button
                key={chat.id}
                onClick={() => setSelectedChat(chat)}
                className="w-full luxury-surface-interactive p-4 rounded-2xl flex items-center gap-4 text-left group"
              >
                <div className="relative">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-b from-white to-zinc-200 text-black flex items-center justify-center text-sm font-bold shadow-sm">
                    {chat.other_user?.name.charAt(0) || 'U'}
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-black rounded-full" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="font-semibold text-sm text-white truncate tracking-tight group-hover:text-zinc-300 transition-colors">
                      {chat.other_user?.name || 'Campus Student'}
                    </h3>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        unread > 0 ? 'text-emerald-400 font-semibold' : 'text-zinc-500'
                      }`}
                    >
                      {new Date(chat.updated_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-xs truncate tracking-tight flex items-center gap-1.5 ${
                        unread > 0 ? 'text-white font-medium' : 'text-zinc-400'
                      }`}
                    >
                      <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span className="truncate">
                        {chatPreviews[chat.id] || chat.listing_title || 'Open encrypted conversation'}
                      </span>
                    </p>
                    {unread > 0 && (
                      <span className="shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-500 text-black font-mono text-[10px] font-bold flex items-center justify-center">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="luxury-surface rounded-3xl p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl luxury-inset-sm flex items-center justify-center mx-auto text-zinc-500">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">No messages yet</h2>
            <p className="text-xs text-zinc-400 max-w-sm mx-auto mt-1">
              Open any item posted by a student and click <strong>Message Seller</strong> to start an E2E encrypted chat.
            </p>
          </div>
          <button
            onClick={() => navigate('/')}
            className="luxury-btn-white px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
          >
            Browse Marketplace
          </button>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  resolvePeerPublicKey,
  sendEncryptedChatMessage,
  subscribeToChatMessages,
  subscribeToUserChats,
  type ChatItem as Chat,
  type EncryptedChatMessage,
} from '@/lib/marketplaceStore';
import {
  computeConversationFingerprint,
  decryptMessage,
  deriveChatAesKey,
  ensureUserE2EEKeys,
} from '@/lib/e2ee';
import {
  AlertCircle,
  ArrowLeft,
  History,
  Loader2,
  Lock,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';

interface DecryptedMessage {
  id: string;
  sender_id: string;
  text: string;
  sha256Verified: boolean;
  created_at: string;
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
  const [messages, setMessages] = useState<DecryptedMessage[]>([]);
  const [messageLimit, setMessageLimit] = useState(40);
  const [safetyFingerprint, setSafetyFingerprint] = useState<string>('SHA256-VERIFYING');
  const [e2eeReady, setE2eeReady] = useState(false);

  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Real-time chat list subscription (uses Firestore persistent cache + delta sync)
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
            updates[chat.id] = 'Encrypted message';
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
          updates[chat.id] = 'Encrypted message';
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

  // Subscribe & decrypt messages for the active conversation
  useEffect(() => {
    const uid = session?.user.id;
    if (!selectedChat || !uid) return;

    let cancelled = false;
    let activeAesKey: CryptoKey | null = null;

    setE2eeReady(false);
    setSafetyFingerprint('SHA256-VERIFYING');

    const initKeys = async () => {
      try {
        const [myIdentity, peerKey] = await Promise.all([
          ensureUserE2EEKeys(uid),
          resolvePeerPublicKey(selectedChat, uid),
        ]);

        if (!peerKey) {
          if (!cancelled) {
            setSafetyFingerprint('AWAITING PEER KEY');
            setE2eeReady(false);
          }
          return null;
        }

        const [aesKey, fp] = await Promise.all([
          deriveChatAesKey(uid, peerKey.publicJwk, selectedChat.id),
          computeConversationFingerprint(myIdentity.fingerprint, peerKey.fingerprint),
        ]);

        if (!cancelled) {
          setSafetyFingerprint(fp);
          setE2eeReady(true);
        }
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
                text: '[Awaiting peer E2EE public key]',
                sha256Verified: false,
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
              sha256Verified: res.sha256Verified,
              created_at: m.created_at,
            };
          })
        );

        if (!cancelled) {
          setMessages(decrypted);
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
      toast.error(err?.message || 'Failed to send encrypted message');
    } finally {
      setSending(false);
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
    return (
      <div className="max-w-3xl mx-auto luxury-surface rounded-3xl p-5 flex flex-col h-[calc(100vh-12rem)] min-h-[500px]">
        {/* Chat Header with E2EE + SHA-256 Safety Fingerprint */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => {
                setSelectedChat(null);
                setMessages([]);
                setMessageLimit(40);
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

          <div
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono text-emerald-300 shrink-0"
            title="End-to-End Encrypted using ECDH P-256, SHA-256 key derivation & integrity hash, and AES-256-GCM"
          >
            <Lock className="w-3 h-3" />
            <span>SHA256: {safetyFingerprint}</span>
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto py-4 space-y-3 px-1">
          <div className="flex flex-col items-center gap-2 my-2">
            <span className="font-mono text-[10px] text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full inline-flex items-center gap-1.5">
              <Lock className="w-3 h-3" />
              <span>End-to-End Encrypted · ECDH + SHA-256 + AES-256-GCM</span>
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
              Waiting for the other student to sign in once to publish their E2EE public key.
            </div>
          )}

          {messages.length === 0 ? (
            <p className="text-center text-xs text-zinc-500 py-10">
              No messages yet. Send an end-to-end encrypted message below to coordinate your campus meetup.
            </p>
          ) : (
            messages.map((msg) => {
              const isMe = msg.sender_id === session?.user.id;
              return (
                <div
                  key={msg.id}
                  className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-xs leading-relaxed tracking-tight ${isMe
                      ? 'bg-gradient-to-b from-white to-zinc-100 text-black font-medium rounded-tr-sm shadow-sm'
                      : 'luxury-surface text-zinc-200 rounded-tl-sm border border-white/[0.08]'
                      }`}
                  >
                    <p>{msg.text}</p>
                    <div
                      className={`flex items-center gap-1.5 font-mono text-[9px] mt-1 tabular-nums ${isMe ? 'text-zinc-600 justify-end' : 'text-zinc-500'
                        }`}
                    >
                      {msg.sha256Verified && (
                        <span title="SHA-256 integrity verified">✓ SHA256</span>
                      )}
                      <span>
                        {new Date(msg.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Message Input */}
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
                ? 'Type an E2E encrypted message...'
                : 'Awaiting peer E2EE public key...'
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
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-20">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Campus Messages</h1>
          <p className="text-xs text-zinc-400 mt-1 tracking-tight">
            End-to-end encrypted student conversations stored in Firebase Realtime Database.
          </p>
        </div>
        <span className="luxury-pill px-3 py-1 rounded-full text-[10px] font-mono text-emerald-300 inline-flex items-center gap-1.5 shrink-0">
          <Lock className="w-3 h-3" />
          <span>E2EE · SHA-256</span>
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
          {chats.map((chat) => (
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
                  <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
                    {new Date(chat.updated_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 truncate tracking-tight flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    {chatPreviews[chat.id] || chat.listing_title || 'Open encrypted conversation'}
                  </span>
                </p>
              </div>
            </button>
          ))}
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

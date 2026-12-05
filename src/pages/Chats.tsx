import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getUserChats, sendChatMessage, type ChatItem as Chat } from '@/lib/marketplaceStore';
import { ArrowLeft, Loader2, MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

export default function Chats() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialChatId = searchParams.get('chatId');

  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (session?.user.id) fetchChats();
    else {
      setChats([]);
      setLoading(false);
    }
  }, [session?.user.id]);

  const fetchChats = async () => {
    if (!session?.user.id) return;
    setLoading(true);
    try {
      const data = await getUserChats(session.user.id);
      setChats(data);
      if (initialChatId) {
        const matched = data.find((c) => c.id === initialChatId);
        if (matched) setSelectedChat(matched);
      }
    } catch (error) {
      console.error('Error fetching chats:', error);
      setChats([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || !selectedChat || !session?.user.id || sending) return;

    const text = messageText.trim();
    setSending(true);
    try {
      const sent = await sendChatMessage(selectedChat.id, session.user.id, text);
      const updatedChat: Chat = {
        ...selectedChat,
        messages: [...(selectedChat.messages || []), sent],
        last_message: sent.text,
        updated_at: sent.created_at,
      };
      setSelectedChat(updatedChat);
      setChats((prev) => prev.map((c) => (c.id === updatedChat.id ? updatedChat : c)));
      setMessageText('');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to send message');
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
    const threadMessages = selectedChat.messages || [];

    return (
      <div className="max-w-3xl mx-auto luxury-surface rounded-3xl p-5 flex flex-col h-[calc(100vh-12rem)] min-h-[500px]">
        {/* Chat Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setSelectedChat(null)} 
              className="luxury-pill w-8 h-8 rounded-xl flex items-center justify-center text-zinc-400 hover:text-white"
              aria-label="Back to chat list"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-white to-zinc-200 text-black flex items-center justify-center font-bold text-sm shrink-0 shadow-sm">
              {selectedChat.other_user?.name.charAt(0) || 'U'}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="font-semibold text-white text-sm tracking-tight">{selectedChat.other_user?.name || 'Campus Peer'}</h2>
                <ShieldCheck className="w-3.5 h-3.5 text-zinc-300" />
              </div>
              <p className="text-[11px] text-zinc-400 font-mono truncate max-w-[240px]">
                {selectedChat.listing_title || 'Verified Campus Student'}
              </p>
            </div>
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto py-4 space-y-3 px-1">
          <div className="flex justify-center my-2">
            <span className="font-mono text-[10px] text-zinc-500 luxury-inset-sm px-2.5 py-0.5 rounded-full">
              Verified Campus Messaging
            </span>
          </div>

          {threadMessages.length === 0 ? (
            <p className="text-center text-xs text-zinc-500 py-10">
              No messages in this conversation yet. Send a message below to coordinate a campus meetup.
            </p>
          ) : (
            threadMessages.map((msg, idx) => {
              const isMe = msg.sender_id === session?.user.id;
              return (
                <div 
                  key={idx} 
                  className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  <div 
                    className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-xs leading-relaxed tracking-tight ${
                      isMe 
                        ? 'bg-gradient-to-b from-white to-zinc-100 text-black font-medium rounded-tr-sm shadow-sm' 
                        : 'luxury-surface text-zinc-200 rounded-tl-sm border border-white/[0.08]'
                    }`}
                  >
                    <p>{msg.text}</p>
                    <span className={`block font-mono text-[9px] mt-1 tabular-nums ${isMe ? 'text-zinc-600 text-right' : 'text-zinc-500'}`}>
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Message Input */}
        <form onSubmit={handleSendMessage} className="pt-3 border-t border-white/[0.08] flex items-center gap-2">
          <input 
            type="text"
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Type a message to agree on meetup location..." 
            className="flex-1 luxury-inset-sm rounded-xl px-4 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/[0.3] tracking-tight"
          />
          <button 
            type="submit" 
            disabled={sending || !messageText.trim()}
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
      
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Campus Messages</h1>
        <p className="text-xs text-zinc-400 mt-1 tracking-tight">Coordinate direct campus hand-offs and negotiate listings.</p>
      </div>

      {chats.length > 0 ? (
        <div className="luxury-surface rounded-3xl p-5 space-y-3">
          {chats.map(chat => (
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
                    {new Date(chat.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 truncate tracking-tight">
                  {chat.last_message || chat.listing_title || 'Start the conversation...'}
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
              Open any item in the marketplace and click <strong>Message Seller</strong> to start a conversation.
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

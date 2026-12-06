import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  createLostFoundItem,
  deleteLostFoundItem,
  getLostAndFoundItems,
  startOrOpenChat,
  toggleLostFoundResolved,
  type LostFoundItem,
  type LostFoundKind,
} from '@/lib/marketplaceStore';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

export default function LostAndFound() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<'all' | LostFoundKind>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Report Modal state
  const [showForm, setShowForm] = useState(false);
  const [kind, setKind] = useState<LostFoundKind>('lost');
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [messagingId, setMessagingId] = useState<string | null>(null);

  const fetchItems = async () => {
    setLoading(true);
    setDbError(null);
    try {
      const data = await getLostAndFoundItems({
        kind: filterKind,
        search: searchQuery,
      });
      setItems(data);
    } catch (err: any) {
      setDbError(err?.message || 'Unable to load Lost & Found items.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchItems();
  }, [filterKind]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchItems();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    if (!title.trim() || !location.trim() || !description.trim()) {
      toast.error('Please fill in item name, campus location, and description.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createLostFoundItem({
        user_id: user.id,
        reporter_name: user.displayName || 'Campus Student',
        kind,
        title,
        location,
        description,
      });
      setItems((prev) => [created, ...prev]);
      setTitle('');
      setLocation('');
      setDescription('');
      setShowForm(false);
      toast.success(`Posted ${kind === 'lost' ? 'Lost' : 'Found'} item.`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to post item.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleResolved = async (item: LostFoundItem) => {
    if (!user?.id) return;
    const nextStatus = item.status === 'resolved' ? 'open' : 'resolved';
    try {
      await toggleLostFoundResolved(item.id, user.id, nextStatus);
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, status: nextStatus } : x))
      );
      toast.success(nextStatus === 'resolved' ? 'Marked as resolved!' : 'Reopened item.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update status.');
    }
  };

  const handleDelete = async (item: LostFoundItem) => {
    if (!user?.id) return;
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    try {
      await deleteLostFoundItem(item.id, user.id);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      toast.success('Post deleted.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete post.');
    }
  };

  const handleMessageReporter = async (item: LostFoundItem) => {
    if (!user?.id) return;
    setMessagingId(item.id);
    try {
      const chat = await startOrOpenChat({
        buyerId: user.id,
        buyerName: user.displayName || 'Campus Peer',
        sellerId: item.user_id,
        sellerName: item.reporter_name || 'Campus Student',
        listingId: `lf_${item.id}`,
        listingTitle: `[${item.kind.toUpperCase()}] ${item.title}`,
      });
      navigate(`/chats?chatId=${encodeURIComponent(chat.id)}`);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to open E2E chat.');
    } finally {
      setMessagingId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-widest text-emerald-400">
            Campus Recovery Desk
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-1">
            Lost &amp; Found
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Report misplaced IDs, electronics, or keys and coordinate verified campus returns.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="luxury-btn-white px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 self-start sm:self-auto"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4 stroke-[2.5]" />}
          <span>{showForm ? 'Close Form' : 'Report Lost / Found'}</span>
        </button>
      </div>

      {/* Report Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="luxury-surface rounded-3xl p-6 border border-white/[0.12] space-y-4"
        >
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#09090b] border border-white/[0.08] max-w-xs">
            <button
              type="button"
              onClick={() => setKind('lost')}
              className={`py-2 rounded-xl text-xs font-semibold transition-all ${
                kind === 'lost' ? 'bg-amber-400 text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              I Lost Something
            </button>
            <button
              type="button"
              onClick={() => setKind('found')}
              className={`py-2 rounded-xl text-xs font-semibold transition-all ${
                kind === 'found' ? 'bg-emerald-400 text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              I Found Something
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-zinc-400 uppercase">Item Name</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Black Casio fx-991EX / Student ID Card"
                required
                className="w-full luxury-inset-sm rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/[0.3]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-zinc-400 uppercase">
                Campus Location
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., AB-1 Lab 3, Central Library, Canteen"
                required
                className="w-full luxury-inset-sm rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/[0.3]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-mono text-zinc-400 uppercase">
              Identifying Details
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Color, stickers, time spotted, or where to collect..."
              required
              className="w-full luxury-inset-sm rounded-xl px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/[0.3] resize-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="luxury-btn-white px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Publish to Campus Board</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl luxury-inset-sm self-start">
          {(['all', 'lost', 'found'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterKind(tab)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-all ${
                filterKind === tab
                  ? 'bg-white text-black font-semibold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearch} className="flex items-center gap-2 sm:w-80">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search item or location..."
              className="w-full luxury-inset-sm rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/[0.3]"
            />
          </div>
          <button
            type="submit"
            className="luxury-pill px-3.5 py-2 rounded-xl text-xs text-zinc-300 hover:text-white"
          >
            Find
          </button>
        </form>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="w-7 h-7 animate-spin text-white" />
        </div>
      ) : dbError ? (
        <div className="luxury-surface rounded-3xl p-8 text-center space-y-3 border border-amber-500/20">
          <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
          <p className="text-xs text-zinc-300 max-w-md mx-auto">{dbError}</p>
        </div>
      ) : items.length === 0 ? (
        <div className="luxury-surface rounded-3xl p-12 text-center space-y-2 border border-white/[0.08]">
          <p className="text-sm font-semibold text-white">No Lost &amp; Found posts yet</p>
          <p className="text-xs text-zinc-400">
            Click <strong>Report Lost / Found</strong> above if you misplaced or found something on campus.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => {
            const isOwner = item.user_id === user?.id;
            const isResolved = item.status === 'resolved';
            return (
              <div
                key={item.id}
                className={`luxury-surface rounded-2xl p-5 border space-y-3 transition-opacity ${
                  isResolved ? 'border-white/[0.05] opacity-70' : 'border-white/[0.1]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${
                        item.kind === 'lost'
                          ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                          : 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/30'
                      }`}
                    >
                      {item.kind}
                    </span>
                    {isResolved && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-white/10 text-zinc-300 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        Resolved
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500">
                    {new Date(item.created_at).toLocaleDateString()}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{item.description}</p>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-300">
                  <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>{item.location}</span>
                </div>

                <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-400 truncate">
                    By <span className="text-zinc-200 font-medium">{item.reporter_name}</span>
                  </span>

                  <div className="flex items-center gap-2 shrink-0">
                    {isOwner ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleResolved(item)}
                          className="luxury-pill px-3 py-1.5 rounded-xl text-[11px] text-zinc-200 hover:text-white"
                        >
                          {isResolved ? 'Reopen' : 'Mark Resolved'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="p-1.5 rounded-xl text-zinc-400 hover:text-red-400 transition-colors"
                          title="Delete post"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={messagingId === item.id}
                        onClick={() => handleMessageReporter(item)}
                        className="luxury-btn-white px-3 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {messagingId === item.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <MessageSquare className="w-3 h-3" />
                        )}
                        <span>Message</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

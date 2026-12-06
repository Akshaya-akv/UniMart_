import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, Loader2, X, SlidersHorizontal, Sparkles } from 'lucide-react';
import { CATEGORIES } from '@/lib/mockData';
import { ListingCard } from '@/components/listings/ListingCard';
import { getActiveListings } from '@/lib/marketplaceStore';
import type { Listing } from '@/types/database.types';

export default function Search() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      if (query) {
        setSearchParams({ q: query });
      } else {
        setSearchParams({});
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    fetchListings();
  }, [debouncedQuery, activeFilter]);

  const fetchListings = async () => {
    setLoading(true);
    try {
      const isType = activeFilter && ['sell', 'lend', 'free'].includes(activeFilter);
      const data = await getActiveListings({
        search: debouncedQuery || undefined,
        type: isType ? activeFilter : undefined,
        category: activeFilter && !isType ? activeFilter : undefined,
      });
      setListings(data);
    } catch (error) {
      console.error('Error fetching search results:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-20">
      {/* Flagship Studio Command Header */}
      <section className="relative overflow-hidden luxury-surface rounded-3xl p-6 sm:p-8 border border-white/[0.1] shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
        <div className="pointer-events-none absolute -top-24 right-0 w-96 h-64 rounded-full bg-gradient-to-bl from-emerald-500/[0.12] via-sky-500/[0.05] to-transparent blur-3xl" />

        <div className="relative z-10 space-y-6">
          {/* Top Row: Eyebrow + Live Count Pill */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="luxury-pill px-3 py-1 rounded-full inline-flex items-center gap-2 text-[11px] font-mono text-zinc-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 relative">
                <span className="absolute -inset-0.5 rounded-full bg-emerald-400/40 animate-ping" />
              </span>
              <span>LIVE CAMPUS INVENTORY</span>
            </div>

            <div className="px-3 py-1 rounded-full bg-white/[0.05] border border-white/[0.08] font-mono text-[11px] text-zinc-300 tabular-nums inline-flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-emerald-400" />
              <span>
                {listings.length} {listings.length === 1 ? 'listing' : 'listings'} available
              </span>
            </div>
          </div>

          {/* Editorial Title */}
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] titanium-title">
              Campus Catalog
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 tracking-tight">
              Discover verified student gear, textbooks, electronics, and essentials across Amrita Chennai.
            </p>
          </div>

          {/* Elevated Command Search Input */}
          <div className="relative group">
            <div className="absolute -inset-0.5 rounded-2xl bg-gradient-to-r from-emerald-500/20 via-white/10 to-sky-500/20 opacity-0 group-focus-within:opacity-100 blur-md transition-opacity duration-300 -z-10" />
            <div className="flex items-center w-full bg-[#07080b]/90 backdrop-blur-xl border border-white/[0.12] hover:border-white/[0.22] focus-within:border-white/[0.38] rounded-2xl px-4 py-3.5 shadow-[0_8px_30px_rgba(0,0,0,0.6)] transition-all">
              <SearchIcon className="h-4 w-4 text-zinc-400 shrink-0 mr-3" />
              <input
                autoFocus
                type="text"
                placeholder="Search textbooks (DBMS, OS), calculators, electronics, lab kits..."
                className="w-full bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none tracking-tight"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query ? (
                <button
                  onClick={() => setQuery('')}
                  className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="hidden sm:inline-block font-mono text-[10px] px-2 py-0.5 rounded-lg bg-white/[0.05] text-zinc-500 border border-white/[0.08] shrink-0">
                  TYPE TO FILTER
                </span>
              )}
            </div>
          </div>

          {/* Clean Two-Tier Filter Architecture (No Cut-off Scrollbars) */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
            {/* Exchange Mode Segmented Switch */}
            <div className="inline-flex flex-wrap items-center p-1 rounded-2xl bg-black/50 border border-white/[0.08] self-start">
              <button
                onClick={() => setActiveFilter(null)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all duration-150 ${
                  activeFilter === null
                    ? 'bg-white text-black font-semibold shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                All
              </button>
              {['sell', 'lend', 'free'].map((type) => (
                <button
                  key={type}
                  onClick={() => setActiveFilter(type)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-medium capitalize transition-all duration-150 ${
                    activeFilter === type
                      ? 'bg-white text-black font-semibold shadow-sm'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {type === 'lend' ? 'Borrow / Lend' : type}
                </button>
              ))}
            </div>

            {/* Wrapped Category Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveFilter(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all duration-150 border ${
                    activeFilter === cat
                      ? 'bg-white text-black border-white font-semibold shadow-sm'
                      : 'bg-white/[0.03] border-white/[0.07] text-zinc-300 hover:text-white hover:border-white/[0.18] hover:bg-white/[0.06]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Active Filter Status */}
      {(activeFilter || debouncedQuery) && (
        <div className="flex items-center justify-between px-1">
          <p className="text-xs font-mono text-zinc-400">
            Showing results
            {activeFilter ? ` in "${activeFilter === 'lend' ? 'Borrow / Lend' : activeFilter}"` : ''}
            {debouncedQuery ? ` matching "${debouncedQuery}"` : ''}
          </p>
          <button
            onClick={() => {
              setQuery('');
              setActiveFilter(null);
            }}
            className="text-xs font-mono text-zinc-400 hover:text-white inline-flex items-center gap-1 transition-colors"
          >
            <X className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="flex flex-col justify-center items-center py-24 gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-white" />
          <span className="font-mono text-[11px] text-zinc-500">Scanning campus listings...</span>
        </div>
      ) : listings.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {listings.map((listing) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              onDeleted={(deletedId) =>
                setListings((prev) => prev.filter((item) => item.id !== deletedId))
              }
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-20 px-4 rounded-3xl luxury-surface border border-white/[0.08]">
          <div className="w-12 h-12 rounded-2xl luxury-inset-sm flex items-center justify-center mx-auto mb-3 text-zinc-500">
            <SlidersHorizontal className="w-5 h-5" />
          </div>
          <p className="text-base font-semibold text-white mb-1">No matching campus listings</p>
          <p className="text-xs text-zinc-400 max-w-sm mx-auto mb-5">
            Try adjusting your search terms or clearing the current category filter.
          </p>
          <button
            onClick={() => {
              setQuery('');
              setActiveFilter(null);
            }}
            className="luxury-btn-white px-4 py-2 rounded-xl text-xs font-semibold"
          >
            Reset Filters
          </button>
        </div>
      )}
    </div>
  );
}

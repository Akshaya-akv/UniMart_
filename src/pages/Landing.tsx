import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { CampusTeaserPlayer } from '@/components/landing/CampusTeaserPlayer';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCheck,
  KeyRound,
  Lock,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Tag,
} from 'lucide-react';

export default function Landing() {
  const { session } = useAuth();

  const ctaHref = session ? '/' : '/login';
  const ctaLabel = session ? 'Open Marketplace' : 'Sign In with Campus Mail';
  const lostFoundHref = session ? '/lost-found' : '/login';

  return (
    <div className="min-h-screen bg-[#040406] text-[#f4f4f6] font-sans antialiased selection:bg-white selection:text-black relative overflow-x-hidden">
      {/* Subtle Architectural Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10 select-none">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255, 255, 255, 0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.035) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage: 'radial-gradient(ellipse 80% 60% at 50% 10%, #000 25%, transparent 85%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 80% 60% at 50% 10%, #000 25%, transparent 85%)',
          }}
        />
        <div className="absolute -top-32 right-0 w-[640px] h-[480px] rounded-full bg-gradient-to-bl from-emerald-500/[0.10] via-sky-500/[0.04] to-transparent blur-[140px]" />
        <div className="absolute bottom-0 -left-24 w-[520px] h-[420px] rounded-full bg-gradient-to-tr from-white/[0.05] to-transparent blur-[140px]" />
      </div>

      {/* Floating Minimalist Top Bar */}
      <header className="sticky top-0 z-40 w-full px-4 sm:px-8 pt-4 pb-2">
        <div className="max-w-6xl mx-auto flex items-center justify-between h-14 px-4 sm:px-5 rounded-2xl luxury-dock">
          <Link to="/landing" className="flex items-center gap-2.5 group">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-b from-white to-zinc-300 text-black flex items-center justify-center shadow-[0_0_15px_rgba(255,255,255,0.2)]">
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M12 2L1 21h22L12 2zm0 4.5l7.5 13H4.5L12 6.5z" />
              </svg>
            </div>
            <span className="font-bold text-sm tracking-tight text-white">UniMart</span>
            <span className="hidden sm:inline-block font-mono text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-400 border border-white/[0.08]">
              AMRITA CHENNAI
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs text-zinc-400">
            <a href="#exchange" className="hover:text-white transition-colors">
              Exchange
            </a>
            <a href="#lost-found" className="hover:text-white transition-colors">
              Lost &amp; Found
            </a>
            <a href="#protocol" className="hover:text-white transition-colors">
              Protocol
            </a>
          </nav>

          <Link
            to={ctaHref}
            className="luxury-btn-white px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <span>{session ? 'Open App' : 'Sign In'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-10 sm:pt-14 pb-24 space-y-24">
        {/* Asymmetric Split Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Left Editorial Column */}
          <div className="lg:col-span-5 space-y-6 text-left">
            <div className="luxury-pill px-3.5 py-1.5 rounded-full inline-flex items-center gap-2 text-[11px] font-mono text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 relative">
                <span className="absolute -inset-0.5 rounded-full bg-emerald-400/40 animate-ping" />
              </span>
              <span>@CH.STUDENTS.AMRITA.EDU</span>
            </div>

            <h1 className="text-4xl sm:text-5xl xl:text-6xl font-extrabold tracking-[-0.035em] leading-[1.04]">
              <span className="titanium-title block">Campus Exchange.</span>
              <span className="titanium-sub font-normal block mt-1">Zero Outsiders.</span>
            </h1>

            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-md">
              Trade gear, share course notes, recover lost campus items, and chat end-to-end
              encrypted—exclusively for verified Amrita Chennai students.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to={ctaHref}
                className="luxury-btn-white px-6 py-3 rounded-2xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <span>{ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to={lostFoundHref}
                className="luxury-pill px-5 py-3 rounded-2xl text-xs sm:text-sm font-medium text-zinc-200 hover:text-white inline-flex items-center gap-2"
              >
                <MapPin className="w-3.5 h-3.5 text-amber-400" />
                <span>Lost &amp; Found</span>
              </Link>
            </div>

            <div className="pt-4 border-t border-white/[0.08] grid grid-cols-3 gap-4 max-w-md">
              <div>
                <p className="text-sm font-bold text-white font-mono">6-Digit</p>
                <p className="text-[11px] text-zinc-500">Email OTP Gate</p>
              </div>
              <div>
                <p className="text-sm font-bold text-white font-mono">ECDH P-256</p>
                <p className="text-[11px] text-zinc-500">E2E Encrypted</p>
              </div>
              <div>
                <p className="text-sm font-bold text-white font-mono">₹0 Fees</p>
                <p className="text-[11px] text-zinc-500">Peer-to-Peer</p>
              </div>
            </div>
          </div>

          {/* Right Live Walkthrough Stage */}
          <div className="lg:col-span-7">
            <CampusTeaserPlayer />
          </div>
        </section>

        {/* 3-Column Bento Architecture (with Dedicated Lost & Found Column) */}
        <section id="exchange" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-widest text-emerald-400">
                Unified Campus Grid
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-1">
                Three pillars built for daily student life
              </h2>
            </div>
            <span className="font-mono text-xs text-zinc-500">
              Real-time Firebase RTDB · Verified .edu only
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Column 1: Marketplace & Notes */}
            <div className="luxury-surface rounded-3xl p-6 border border-white/[0.08] flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl luxury-inset-sm flex items-center justify-center text-emerald-400">
                    <Tag className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-[10px] px-2.5 py-1 rounded-full bg-white/[0.05] text-zinc-400">
                    SELL · LEND · FREE
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white">Marketplace &amp; Notes</h3>
                  <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 leading-relaxed">
                    List textbooks, calculators, and lab hardware with zero markups, or upvote
                    course-coded lecture notes in the Notes Hub.
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <div className="rounded-2xl bg-black/40 border border-white/[0.07] p-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <BookOpen className="w-4 h-4 text-purple-400" />
                    <span className="text-xs font-medium text-zinc-200">CS201 Notes &amp; PYQs</span>
                  </div>
                  <span className="font-mono text-[10px] text-emerald-400">Upvoted</span>
                </div>
                <div className="rounded-2xl bg-black/40 border border-white/[0.07] p-3 flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-200">Real Student Listings</span>
                  <span className="font-mono text-[10px] text-zinc-400">Owner Controls</span>
                </div>
              </div>
            </div>

            {/* Column 2: Dedicated Lost & Found Column */}
            <div
              id="lost-found"
              className="relative rounded-3xl p-6 border border-amber-400/25 bg-gradient-to-b from-amber-500/[0.07] via-[#0b0c10] to-[#08090c] flex flex-col justify-between space-y-6 shadow-[0_0_40px_rgba(251,191,36,0.06)]"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-[10px] px-2.5 py-1 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30">
                    CAMPUS RECOVERY
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white">Lost &amp; Found Desk</h3>
                  <p className="text-xs sm:text-sm text-zinc-300/90 mt-1.5 leading-relaxed">
                    Misplaced your ID card, AirPods, or lab manual? Post a Lost or Found alert
                    with the exact campus block and message the finder directly.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="rounded-2xl bg-black/50 border border-white/[0.08] p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300">
                      LOST
                    </span>
                    <p className="text-xs font-medium text-white truncate mt-1">
                      Amrita Student ID Card
                    </p>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-400 shrink-0">Library</span>
                </div>

                <div className="rounded-2xl bg-black/50 border border-white/[0.08] p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300">
                      FOUND
                    </span>
                    <p className="text-xs font-medium text-white truncate mt-1">
                      Casio Scientific Calculator
                    </p>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-400 shrink-0">AB-1 Lab</span>
                </div>

                <Link
                  to={lostFoundHref}
                  className="w-full py-2.5 rounded-xl bg-white text-black text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-zinc-200 transition-colors mt-1"
                >
                  <span>Open Lost &amp; Found</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Column 3: E2E Encrypted Messaging */}
            <div className="luxury-surface rounded-3xl p-6 border border-white/[0.08] flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl luxury-inset-sm flex items-center justify-center text-sky-400">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-[10px] px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                    AES-256-GCM
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white">E2E Encrypted Chat</h3>
                  <p className="text-xs sm:text-sm text-zinc-400 mt-1.5 leading-relaxed">
                    On-device ECDH P-256 keys with password-wrapped cross-device sync, live
                    delivery/read ticks, notification bell, and instant user blocking.
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <div className="rounded-2xl bg-black/40 border border-white/[0.07] p-3 flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-200 inline-flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-emerald-400" />
                    Cross-device key sync
                  </span>
                  <CheckCheck className="w-4 h-4 text-sky-400" />
                </div>
                <div className="rounded-2xl bg-black/40 border border-white/[0.07] p-3 flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-200 inline-flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    SHA-256 integrity verified
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">On-Device</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Clean Horizontal Protocol Strip */}
        <section
          id="protocol"
          className="luxury-surface rounded-3xl p-6 sm:p-8 border border-white/[0.08] grid grid-cols-1 md:grid-cols-3 gap-6 items-center"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-xl luxury-inset-sm flex items-center justify-center text-white shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <p className="font-mono text-[10px] text-zinc-500">01 · VERIFY</p>
              <p className="text-sm font-semibold text-white">6-Digit Campus OTP</p>
              <p className="text-xs text-zinc-400 mt-0.5">
                Only `@ch.students.amrita.edu` emails can register.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-xl luxury-inset-sm flex items-center justify-center text-amber-300 shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <p className="font-mono text-[10px] text-zinc-500">02 · EXCHANGE OR RECOVER</p>
              <p className="text-sm font-semibold text-white">List Gear or Lost Items</p>
              <p className="text-xs text-zinc-400 mt-0.5">
                Post items for sale, lending, notes, or campus Lost &amp; Found.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-xl luxury-inset-sm flex items-center justify-center text-emerald-400 shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <p className="font-mono text-[10px] text-zinc-500">03 · MEET SAFELY</p>
              <p className="text-sm font-semibold text-white">Encrypted Hand-Offs</p>
              <p className="text-xs text-zinc-400 mt-0.5">
                Coordinate on campus with full E2E privacy on any device.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.06] py-8 px-4 sm:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500 font-mono">
          <span>UniMart (CampMart) · Amrita Chennai Campus Exchange</span>
          <span>ECDH P-256 · AES-256-GCM · Lost &amp; Found · Firebase RTDB</span>
        </div>
      </footer>
    </div>
  );
}

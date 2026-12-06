import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  ArrowRight,
  BookOpen,
  CheckCheck,
  KeyRound,
  Lock,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
  Zap,
} from 'lucide-react';

export default function Landing() {
  const { session } = useAuth();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    // Slightly slower playback extends the teaser rhythm
    video.playbackRate = 0.72;
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
      setIsPlaying(true);
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const restartVideo = () => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    video.playbackRate = 0.72;
    void video.play();
    setIsPlaying(true);
  };

  const ctaHref = session ? '/' : '/login';
  const ctaLabel = session ? 'Open Marketplace' : 'Sign In with Campus Mail';

  return (
    <div className="min-h-screen bg-[#050507] text-[#f4f4f6] font-sans antialiased selection:bg-white selection:text-black relative overflow-x-hidden">
      {/* Ambient Background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10 select-none">
        <div
          className="absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255, 255, 255, 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.04) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            maskImage: 'radial-gradient(ellipse 75% 60% at 50% 15%, #000 30%, transparent 85%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 75% 60% at 50% 15%, #000 30%, transparent 85%)',
          }}
        />
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[400px] rounded-full bg-gradient-to-b from-white/[0.08] via-zinc-400/[0.02] to-transparent blur-[120px]" />
        <div className="absolute top-[30%] -left-24 w-[520px] h-[420px] rounded-full bg-gradient-to-br from-sky-500/[0.10] via-blue-600/[0.02] to-transparent blur-[130px]" />
        <div className="absolute top-[55%] -right-24 w-[520px] h-[420px] rounded-full bg-gradient-to-bl from-emerald-500/[0.08] via-teal-600/[0.02] to-transparent blur-[130px]" />
      </div>

      {/* Top Glass Header */}
      <header className="sticky top-0 z-40 w-full px-4 sm:px-8 pt-4 pb-2">
        <div className="max-w-6xl mx-auto flex items-center justify-between h-16 px-5 sm:px-6 rounded-2xl luxury-dock">
          <Link to="/landing" className="flex items-center gap-3 group">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-b from-white via-zinc-200 to-zinc-300 text-black flex items-center justify-center shadow-[0_0_15px_rgba(255,255,255,0.2)] transition-transform group-hover:scale-105">
              <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                <path d="M12 2L1 21h22L12 2zm0 4.5l7.5 13H4.5L12 6.5z" />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-sm tracking-[-0.02em] text-white flex items-center gap-1.5">
                UniMart
                <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-300 border border-white/[0.08] tracking-widest font-semibold">
                  CAMPUS
                </span>
              </span>
              <span className="font-mono text-[10px] text-zinc-500 -mt-0.5 hidden sm:inline-block">
                amrita chennai exchange
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs text-zinc-400">
            <a href="#teaser" className="hover:text-white transition-colors">
              Preview
            </a>
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#workflow" className="hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#security" className="hover:text-white transition-colors">
              E2E Security
            </a>
          </nav>

          <Link
            to={ctaHref}
            className="luxury-btn-white px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <span>{session ? 'Open App' : 'Sign In'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-12 sm:pt-16 pb-24 space-y-28">
        {/* Hero Section */}
        <section className="flex flex-col items-center text-center space-y-7 max-w-3xl mx-auto">
          <div className="luxury-pill px-4 py-1.5 rounded-full inline-flex items-center gap-2 text-xs font-mono text-zinc-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400 relative">
              <span className="absolute -inset-0.5 rounded-full bg-emerald-400/40 animate-ping" />
            </span>
            <span className="tracking-wide">CAMPUS PROTOCOL 2.0</span>
            <span className="text-zinc-600">/</span>
            <span className="text-zinc-400 font-normal">@CH.STUDENTS.AMRITA.EDU</span>
          </div>

          <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-[-0.035em] leading-[1.04]">
            <span className="titanium-title block">The Campus Exchange.</span>
            <span className="titanium-sub font-normal block mt-1.5">Engineered for Trust.</span>
          </h1>

          <p className="text-sm sm:text-base text-zinc-400 max-w-xl leading-relaxed tracking-tight">
            Buy, sell, lend, and share academic notes exclusively with verified Amrita Chennai
            students. Real-time end-to-end encrypted messaging, zero platform fees, zero outsiders.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              to={ctaHref}
              className="luxury-btn-white px-6 py-3 rounded-2xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="#teaser"
              className="luxury-pill px-6 py-3 rounded-2xl text-xs sm:text-sm font-medium text-zinc-200 hover:text-white inline-flex items-center gap-2"
            >
              <Play className="w-3.5 h-3.5 text-emerald-400" />
              <span>Watch Campus Teaser</span>
            </a>
          </div>
        </section>

        {/* Teaser Video Showcase */}
        <section id="teaser" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-widest text-emerald-400">
                Platform Walkthrough
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-1">
                Built for fast campus hand-offs
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="luxury-pill px-3 py-1.5 rounded-xl text-xs text-zinc-300 hover:text-white inline-flex items-center gap-1.5"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={restartVideo}
                className="luxury-pill px-3 py-1.5 rounded-xl text-xs text-zinc-300 hover:text-white inline-flex items-center gap-1.5"
                title="Replay teaser"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay</span>
              </button>
            </div>
          </div>

          <div className="relative group">
            <div className="absolute -inset-1 rounded-[28px] bg-gradient-to-r from-sky-500/20 via-white/10 to-emerald-500/20 blur-2xl opacity-60 -z-10" />
            <div className="luxury-surface rounded-[26px] p-2 sm:p-3 border border-white/[0.12] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-video">
                <video
                  ref={videoRef}
                  src="/unimart-campus-exchange-teaser.webm"
                  autoPlay
                  loop
                  muted
                  playsInline
                  onLoadedMetadata={(e) => {
                    e.currentTarget.playbackRate = 0.72;
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  className="w-full h-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-end justify-between px-5 pb-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/70 border border-white/[0.12] backdrop-blur-md text-[11px] font-mono text-zinc-200">
                    <Sparkles className="w-3 h-3 text-emerald-400" />
                    <span>UniMart Campus Exchange Teaser</span>
                  </div>
                  <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-300">
                    <Lock className="w-3 h-3 text-emerald-400" />
                    <span>Verified Peers Only</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Features Grid */}
        <section id="features" className="space-y-8">
          <div className="max-w-2xl">
            <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
              Core Capabilities
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-white mt-1">
              Everything a semester requires, in one place.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="luxury-surface rounded-3xl p-6 sm:p-7 space-y-3 border border-white/[0.08]">
              <div className="w-10 h-10 rounded-xl luxury-inset-sm flex items-center justify-center text-emerald-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-white">Institutional OTP Gate</h3>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                Strictly restricted to <span className="font-mono text-zinc-200">@ch.students.amrita.edu</span>{' '}
                accounts with 6-digit email OTP verification at registration.
              </p>
            </div>

            <div className="luxury-surface rounded-3xl p-6 sm:p-7 space-y-3 border border-white/[0.08]">
              <div className="w-10 h-10 rounded-xl luxury-inset-sm flex items-center justify-center text-sky-400">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-white">E2E Encrypted Peer Chat</h3>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                On-device ECDH P-256 + AES-256-GCM encryption with SHA-256 integrity checks,
                delivery/read ticks, user blocking, and cross-device encrypted key sync.
              </p>
            </div>

            <div className="luxury-surface rounded-3xl p-6 sm:p-7 space-y-3 border border-white/[0.08]">
              <div className="w-10 h-10 rounded-xl luxury-inset-sm flex items-center justify-center text-amber-400">
                <Tag className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-white">Sell, Lend, or Give Free</h3>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                Real student-posted listings for calculators, lab kits, textbooks, and hostel gear—no
                mock items, no middleman fees, and owner-only listing controls.
              </p>
            </div>

            <div className="luxury-surface rounded-3xl p-6 sm:p-7 space-y-3 border border-white/[0.08]">
              <div className="w-10 h-10 rounded-xl luxury-inset-sm flex items-center justify-center text-purple-400">
                <BookOpen className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-white">Academic Notes Hub</h3>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                Discover and share course-coded lecture notes, lab manuals, and exam prep resources
                ranked by student upvotes.
              </p>
            </div>
          </div>
        </section>

        {/* How It Works (3-Step Flow) */}
        <section id="workflow" className="space-y-8">
          <div className="max-w-2xl">
            <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
              How It Works
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-white mt-1">
              From sign-up to campus meetup in minutes.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                step: '01',
                icon: KeyRound,
                title: 'Verify Your Campus ID',
                desc: 'Register with your institutional email and confirm the 6-digit OTP sent to your inbox.',
              },
              {
                step: '02',
                icon: Zap,
                title: 'Browse or List Gear',
                desc: 'Search by course code or category, save items to your wishlist, or post a listing in seconds.',
              },
              {
                step: '03',
                icon: CheckCheck,
                title: 'Chat Securely & Meet',
                desc: 'Coordinate directly over E2E encrypted chat with live notifications and read receipts.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="luxury-surface rounded-3xl p-6 space-y-4 border border-white/[0.08]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-zinc-500">{item.step}</span>
                    <div className="w-9 h-9 rounded-xl luxury-inset-sm flex items-center justify-center text-white">
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <h3 className="text-base font-semibold text-white">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Security Strip */}
        <section
          id="security"
          className="luxury-surface rounded-3xl p-7 sm:p-10 border border-white/[0.1] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6"
        >
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-emerald-400">
              <Lock className="w-3.5 h-3.5" />
              <span>ZERO-KNOWLEDGE ARCHITECTURE</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Your messages stay between you and your campus peer—across every device.
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              Private ECDH keys are generated on-device and backed up with PBKDF2-SHA256 +
              AES-256-GCM wrapping so you can sign in on any phone or laptop without exposing
              plaintext keys.
            </p>
          </div>
          <Link
            to={ctaHref}
            className="luxury-btn-white px-6 py-3.5 rounded-2xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shrink-0"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.06] py-8 px-4 sm:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500 font-mono">
          <span>UniMart (CampMart) · Amrita Chennai Campus Exchange</span>
          <span>ECDH P-256 · AES-256-GCM · Firebase RTDB</span>
        </div>
      </footer>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  CheckCheck,
  Lock,
  Mail,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
} from 'lucide-react';

interface Scene {
  id: string;
  label: string;
  durationMs: number;
}

const SCENES: Scene[] = [
  { id: 'otp', label: '01 · Campus OTP', durationMs: 4800 },
  { id: 'exchange', label: '02 · Sell · Lend · Free', durationMs: 4500 },
  { id: 'notes', label: '03 · Notes Hub', durationMs: 4400 },
  { id: 'chat', label: '04 · E2E Chat', durationMs: 4800 },
];

const DEMO_EMAIL = 'ch.sc.u4cse23041@ch.students.amrita.edu';
const DEMO_OTP = ['4', '8', '2', '9', '1', '0'];

export function CampusTeaserPlayer() {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [runKey, setRunKey] = useState(0);

  const currentScene = SCENES[sceneIndex];

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setTimeout(() => {
      setSceneIndex((prev) => (prev + 1) % SCENES.length);
    }, currentScene.durationMs);
    return () => window.clearTimeout(timer);
  }, [sceneIndex, isPlaying, currentScene.durationMs, runKey]);

  const handleRestart = () => {
    setSceneIndex(0);
    setRunKey((k) => k + 1);
    setIsPlaying(true);
  };

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {SCENES.map((scene, idx) => {
            const active = idx === sceneIndex;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => {
                  setSceneIndex(idx);
                  setRunKey((k) => k + 1);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-mono transition-all ${
                  active
                    ? 'bg-white text-black font-semibold shadow-sm'
                    : 'luxury-pill text-zinc-400 hover:text-white'
                }`}
              >
                {scene.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="luxury-pill px-3 py-1.5 rounded-xl text-xs text-zinc-300 hover:text-white inline-flex items-center gap-1.5"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={handleRestart}
            className="luxury-pill px-3 py-1.5 rounded-xl text-xs text-zinc-300 hover:text-white inline-flex items-center gap-1.5"
            title="Replay walkthrough"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Replay</span>
          </button>
        </div>
      </div>

      {/* Framed Keynote Viewport */}
      <div className="relative group">
        <div className="absolute -inset-1 rounded-[28px] bg-gradient-to-r from-sky-500/20 via-white/10 to-emerald-500/20 blur-2xl opacity-60 -z-10" />
        <div className="luxury-surface rounded-[26px] p-2 sm:p-3 border border-white/[0.12] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
          <div className="relative rounded-2xl overflow-hidden bg-[#060709] aspect-video flex flex-col justify-between p-5 sm:p-8 select-none">
            {/* Subtle Engineering Grid inside Viewport */}
            <div
              className="pointer-events-none absolute inset-0 opacity-45"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)',
                backgroundSize: '36px 36px',
              }}
            />

            {/* Top Progress Segments */}
            <div className="relative z-10 grid grid-cols-4 gap-2">
              {SCENES.map((scene, idx) => {
                const isDone = idx < sceneIndex;
                const isCurrent = idx === sceneIndex;
                return (
                  <div
                    key={scene.id}
                    className="h-1 rounded-full bg-white/[0.1] overflow-hidden"
                  >
                    {isDone && <div className="h-full w-full bg-emerald-400" />}
                    {isCurrent && (
                      <motion.div
                        key={`${scene.id}-${runKey}-${isPlaying ? 'play' : 'pause'}`}
                        initial={{ width: '0%' }}
                        animate={{ width: isPlaying ? '100%' : '50%' }}
                        transition={{
                          duration: isPlaying ? scene.durationMs / 1000 : 0.3,
                          ease: 'linear',
                        }}
                        className="h-full bg-gradient-to-r from-emerald-400 to-white"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Animated Scene Stage */}
            <div className="relative z-10 flex-1 flex items-center justify-center py-3">
              <AnimatePresence mode="wait">
                {currentScene.id === 'otp' && (
                  <motion.div
                    key="otp"
                    initial={{ opacity: 0, y: 18, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -14, scale: 0.97 }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                    className="w-full max-w-md rounded-2xl bg-[#0c0d10]/95 border border-white/[0.12] p-4 sm:p-5 shadow-2xl space-y-3.5"
                  >
                    <div className="grid grid-cols-2 p-1 rounded-xl bg-black/60 border border-white/[0.08] text-[11px] font-semibold">
                      <div className="py-1.5 text-center text-zinc-500">Sign In</div>
                      <div className="py-1.5 rounded-lg bg-white text-black text-center flex items-center justify-center gap-1.5">
                        <span>Register</span>
                        <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-700 font-mono">
                          OTP
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs sm:text-sm font-bold text-white">
                          Register with your campus email
                        </span>
                        <span className="text-[10px] font-mono text-emerald-400 inline-flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" />
                          Verified
                        </span>
                      </div>
                      <div className="flex items-center gap-2 rounded-xl border border-emerald-400/60 bg-black/60 px-3 py-2 text-xs font-mono text-zinc-100 shadow-[0_0_20px_rgba(16,185,129,0.12)]">
                        <Mail className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <motion.span
                          initial={{ width: 0 }}
                          animate={{ width: 'auto' }}
                          transition={{ duration: 1.4, ease: 'easeInOut' }}
                          className="overflow-hidden whitespace-nowrap"
                        >
                          {DEMO_EMAIL}
                        </motion.span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                        6-Digit Code · Sent to Campus Inbox
                      </span>
                      <div className="grid grid-cols-6 gap-2">
                        {DEMO_OTP.map((digit, i) => (
                          <motion.div
                            key={digit + i}
                            initial={{ opacity: 0.25, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 1.2 + i * 0.14, duration: 0.25 }}
                            className="h-9 sm:h-11 rounded-xl bg-black/70 border border-white/[0.18] flex items-center justify-center font-mono text-sm sm:text-base font-bold text-white"
                          >
                            {digit}
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                )}

                {currentScene.id === 'exchange' && (
                  <motion.div
                    key="exchange"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.45 }}
                    className="w-full max-w-xl flex flex-col items-center gap-5"
                  >
                    <div className="grid grid-cols-3 gap-3 w-full">
                      {[
                        {
                          title: 'Calculus Text',
                          badge: 'SELL · ₹350',
                          badgeClass: 'bg-emerald-400 text-black',
                          meta: 'Good · MA101',
                          delay: 0.1,
                        },
                        {
                          title: 'Casio fx-991EX',
                          badge: 'LEND · ₹0',
                          badgeClass: 'bg-sky-400 text-black',
                          meta: 'Exam Week',
                          delay: 0.25,
                        },
                        {
                          title: 'DSA Lab Kit',
                          badge: 'FREE',
                          badgeClass: 'bg-white text-black',
                          meta: 'CS201 · Hostels',
                          delay: 0.4,
                        },
                      ].map((card) => (
                        <motion.div
                          key={card.title}
                          initial={{ opacity: 0, y: 18 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: card.delay, duration: 0.45 }}
                          className="rounded-2xl bg-[#0e1015] border border-white/[0.12] p-3.5 sm:p-4 space-y-2.5 shadow-xl"
                        >
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold ${card.badgeClass}`}
                          >
                            {card.badge}
                          </span>
                          <p className="text-xs sm:text-sm font-semibold text-white truncate">
                            {card.title}
                          </p>
                          <p className="text-[10px] font-mono text-zinc-400 truncate">
                            {card.meta}
                          </p>
                        </motion.div>
                      ))}
                    </div>

                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.55 }}
                      className="text-center"
                    >
                      <p className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                        Sell · Lend · Share Free
                      </p>
                      <p className="text-[11px] sm:text-xs text-zinc-400 font-mono mt-1">
                        100% real student-posted listings · zero middleman markups
                      </p>
                    </motion.div>
                  </motion.div>
                )}

                {currentScene.id === 'notes' && (
                  <motion.div
                    key="notes"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16 }}
                    transition={{ duration: 0.45 }}
                    className="w-full max-w-lg space-y-3"
                  >
                    {[
                      {
                        code: 'CS201',
                        title: 'Operating Systems — Unit 1–5 Summary',
                        upvotes: 42,
                        delay: 0.1,
                      },
                      {
                        code: 'EC304',
                        title: 'Digital Signal Processing Solved PYQs',
                        upvotes: 31,
                        delay: 0.3,
                      },
                    ].map((note) => (
                      <motion.div
                        key={note.code}
                        initial={{ opacity: 0, x: -16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: note.delay, duration: 0.4 }}
                        className="rounded-2xl bg-[#0e1015] border border-white/[0.12] p-4 flex items-center justify-between gap-4 shadow-xl"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-300 flex items-center justify-center shrink-0">
                            <BookOpen className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] font-mono text-purple-300">
                              {note.code}
                            </span>
                            <p className="text-xs sm:text-sm font-semibold text-white truncate">
                              {note.title}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 px-2.5 py-1 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs font-mono text-emerald-300 inline-flex items-center gap-1.5">
                          <ThumbsUp className="w-3 h-3" />
                          <span>{note.upvotes}</span>
                        </div>
                      </motion.div>
                    ))}
                  </motion.div>
                )}

                {currentScene.id === 'chat' && (
                  <motion.div
                    key="chat"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16 }}
                    transition={{ duration: 0.45 }}
                    className="w-full max-w-md rounded-2xl bg-[#0c0d10]/95 border border-white/[0.12] p-4 space-y-3 shadow-2xl"
                  >
                    <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.08]">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-white text-black font-bold text-xs flex items-center justify-center">
                          A
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-white">Ananya · CSE</p>
                          <p className="text-[10px] font-mono text-zinc-400">
                            Casio fx-991EX
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-mono text-emerald-300 inline-flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" />
                        E2E Encrypted
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <motion.div
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.2 }}
                        className="max-w-[82%] rounded-2xl rounded-tl-sm bg-white/[0.07] border border-white/[0.08] px-3.5 py-2 text-xs text-zinc-100"
                      >
                        Hey! Is the calculator still available for tomorrow&apos;s exam?
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, x: 12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 1.0 }}
                        className="ml-auto max-w-[82%] rounded-2xl rounded-tr-sm bg-white text-black px-3.5 py-2 text-xs font-medium"
                      >
                        <p>Yes! Meet near AB-1 lobby at 4:15 PM.</p>
                        <div className="flex items-center justify-end gap-1 mt-0.5 text-[9px] font-mono text-zinc-600">
                          <span>16:12</span>
                          <CheckCheck className="w-3 h-3 text-sky-500" />
                        </div>
                      </motion.div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Clean Footer Bar (No Third-Party Watermark) */}
            <div className="relative z-10 flex items-center justify-between pt-2 border-t border-white/[0.06]">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/70 border border-white/[0.12] text-[10px] sm:text-[11px] font-mono text-zinc-200">
                <Sparkles className="w-3 h-3 text-emerald-400" />
                <span>UniMart Campus Exchange Walkthrough</span>
              </div>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-300">
                <Lock className="w-3 h-3 text-emerald-400" />
                <span>Verified Peers Only</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

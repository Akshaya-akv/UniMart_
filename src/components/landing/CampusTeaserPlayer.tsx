import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCheck,
  Lock,
  Mail,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';

interface Scene {
  id: string;
  label: string;
  durationMs: number;
}

const SCENES: Scene[] = [
  { id: 'otp', label: '01 · OTP Gate', durationMs: 4600 },
  { id: 'exchange', label: '02 · Exchange', durationMs: 4400 },
  { id: 'lostfound', label: '03 · Lost & Found', durationMs: 4500 },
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
    <div className="relative">
      <div className="absolute -inset-2 rounded-[30px] bg-gradient-to-tr from-emerald-500/15 via-sky-500/10 to-white/10 blur-2xl opacity-70 -z-10" />
      <div className="luxury-surface rounded-[26px] p-2 border border-white/[0.12] shadow-[0_28px_90px_rgba(0,0,0,0.85)]">
        <div className="relative rounded-[20px] overflow-hidden bg-[#06070a] aspect-[16/11] sm:aspect-video flex flex-col justify-between p-4 sm:p-6 select-none">
          {/* Subtle Precision Grid */}
          <div
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          />

          {/* Top Progress Segments */}
          <div className="relative z-10 grid grid-cols-4 gap-1.5">
            {SCENES.map((scene, idx) => {
              const isDone = idx < sceneIndex;
              const isCurrent = idx === sceneIndex;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => {
                    setSceneIndex(idx);
                    setRunKey((k) => k + 1);
                  }}
                  aria-label={scene.label}
                  className="h-1 rounded-full bg-white/[0.1] overflow-hidden cursor-pointer"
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
                </button>
              );
            })}
          </div>

          {/* Animated Scene Stage */}
          <div className="relative z-10 flex-1 flex items-center justify-center py-3">
            <AnimatePresence mode="wait">
              {currentScene.id === 'otp' && (
                <motion.div
                  key="otp"
                  initial={{ opacity: 0, y: 14, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, scale: 0.97 }}
                  transition={{ duration: 0.4, ease: 'easeOut' }}
                  className="w-full max-w-sm rounded-2xl bg-[#0c0d11]/95 border border-white/[0.12] p-4 shadow-2xl space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">Campus Verification</span>
                    <span className="text-[10px] font-mono text-emerald-400 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      OTP Ready
                    </span>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-black/60 px-3 py-2 text-[11px] font-mono text-zinc-100">
                    <Mail className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <motion.span
                      initial={{ width: 0 }}
                      animate={{ width: 'auto' }}
                      transition={{ duration: 1.2, ease: 'easeInOut' }}
                      className="overflow-hidden whitespace-nowrap"
                    >
                      {DEMO_EMAIL}
                    </motion.span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {DEMO_OTP.map((digit, i) => (
                      <motion.div
                        key={digit + i}
                        initial={{ opacity: 0.25, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 1.0 + i * 0.12, duration: 0.2 }}
                        className="h-9 rounded-lg bg-black/70 border border-white/[0.16] flex items-center justify-center font-mono text-sm font-bold text-white"
                      >
                        {digit}
                      </motion.div>
                    ))}
                  </div>
                </motion.div>
              )}

              {currentScene.id === 'exchange' && (
                <motion.div
                  key="exchange"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.4 }}
                  className="w-full max-w-md space-y-3"
                >
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { title: 'Calculus Text', badge: 'SELL · ₹350', cls: 'bg-emerald-400 text-black' },
                      { title: 'Casio fx-991EX', badge: 'LEND · ₹0', cls: 'bg-sky-400 text-black' },
                      { title: 'DSA Lab Kit', badge: 'FREE', cls: 'bg-white text-black' },
                    ].map((card, i) => (
                      <motion.div
                        key={card.title}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.12 }}
                        className="rounded-xl bg-[#0e1015] border border-white/[0.12] p-3 space-y-2"
                      >
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-mono font-bold ${card.cls}`}>
                          {card.badge}
                        </span>
                        <p className="text-xs font-semibold text-white truncate">{card.title}</p>
                      </motion.div>
                    ))}
                  </div>
                  <p className="text-center text-[11px] font-mono text-zinc-400">
                    Real student listings · Zero middleman fees
                  </p>
                </motion.div>
              )}

              {currentScene.id === 'lostfound' && (
                <motion.div
                  key="lostfound"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.4 }}
                  className="w-full max-w-md space-y-2.5"
                >
                  {[
                    {
                      kind: 'LOST',
                      cls: 'bg-amber-400/20 text-amber-300 border-amber-400/30',
                      title: 'Student ID Card · CSE 2nd Yr',
                      loc: 'Central Library · 2nd Floor',
                      delay: 0.1,
                    },
                    {
                      kind: 'FOUND',
                      cls: 'bg-emerald-400/20 text-emerald-300 border-emerald-400/30',
                      title: 'Apple Pencil (2nd Gen)',
                      loc: 'AB-1 Lab 3 · Desk 14',
                      delay: 0.25,
                    },
                  ].map((item) => (
                    <motion.div
                      key={item.title}
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: item.delay }}
                      className="rounded-xl bg-[#0e1015] border border-white/[0.12] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border ${item.cls}`}>
                            {item.kind}
                          </span>
                          <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                        </div>
                        <p className="text-[10px] font-mono text-zinc-400 mt-1 inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-sky-400" />
                          {item.loc}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-white text-black text-[10px] font-semibold shrink-0">
                        Message
                      </span>
                    </motion.div>
                  ))}
                </motion.div>
              )}

              {currentScene.id === 'chat' && (
                <motion.div
                  key="chat"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.4 }}
                  className="w-full max-w-sm rounded-2xl bg-[#0c0d11]/95 border border-white/[0.12] p-3.5 space-y-2.5 shadow-2xl"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
                    <span className="text-xs font-semibold text-white">Ananya · CSE</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[9px] font-mono text-emerald-300 inline-flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" />
                      E2E Encrypted
                    </span>
                  </div>
                  <div className="space-y-2">
                    <div className="max-w-[82%] rounded-2xl rounded-tl-sm bg-white/[0.07] px-3 py-1.5 text-[11px] text-zinc-100">
                      Found your ID near Library Desk 4!
                    </div>
                    <div className="ml-auto max-w-[82%] rounded-2xl rounded-tr-sm bg-white text-black px-3 py-1.5 text-[11px] font-medium">
                      <p>Thank you! Coming to AB-1 now.</p>
                      <div className="flex items-center justify-end gap-1 mt-0.5 text-[9px] font-mono text-zinc-600">
                        <span>16:12</span>
                        <CheckCheck className="w-3 h-3 text-sky-500" />
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Integrated Footer Bar */}
          <div className="relative z-10 flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
            <span className="font-mono text-[10px] text-zinc-400 truncate">
              {currentScene.label}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[10px] font-mono text-zinc-200 inline-flex items-center gap-1 transition-colors"
              >
                {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 transition-colors"
                title="Replay"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

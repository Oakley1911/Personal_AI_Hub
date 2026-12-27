'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Coffee,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';

type Mode = 'focus' | 'short' | 'long';

type SimpleTask = {
  id: string;
  title: string;
  priority: 'low' | 'medium' | 'high';
  status: 'todo' | 'in_progress' | 'done';
};

const MODE_CONFIG: Record<
  Mode,
  { label: string; minutes: number; color: string; bg: string; desc: string }
> = {
  focus: {
    label: 'Fokus',
    minutes: 25,
    color: 'var(--accent)',
    bg: 'var(--sidebar-bg)',
    desc: 'Waktunya fokus penuh tanpa gangguan.',
  },
  short: {
    label: 'Istirahat',
    minutes: 5,
    color: '#38bdf8',
    bg: '#0c2d48',
    desc: 'Regangkan badan, minum air, atau lihat jauh sejenak.',
  },
  long: {
    label: 'Istirahat Panjang',
    minutes: 15,
    color: '#a78bfa',
    bg: '#231942',
    desc: 'Kamu hebat! Isi ulang energimu sebelum sesi berikutnya.',
  },
};

const PRESET_FOCUS = [15, 25, 45, 60];

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + i * 0.16 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.16 + 0.7);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.75);
    });
  } catch {
    // Abaikan jika browser membatasi autoplay audio
  }
}

export default function PomodoroTimer({ tasks }: { tasks: SimpleTask[] }) {
  const [mode, setMode] = useState<Mode>('focus');
  const [focusMinutes, setFocusMinutes] = useState<number>(25);
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [completedSessions, setCompletedSessions] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    const saved = localStorage.getItem('pomodoro_sessions_today');
    const savedDate = localStorage.getItem('pomodoro_sessions_date');
    const today = new Date().toISOString().slice(0, 10);
    if (saved && savedDate === today) return Number(saved) || 0;
    return 0;
  });

  const endTimeRef = useRef<number | null>(null);

  const activeTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'done'),
    [tasks]
  );

  const totalSeconds =
    mode === 'focus' ? focusMinutes * 60 : MODE_CONFIG[mode].minutes * 60;
  const progress = totalSeconds > 0 ? (totalSeconds - secondsLeft) / totalSeconds : 0;

  // Ukuran lingkaran SVG
  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  const config = MODE_CONFIG[mode];

  useEffect(() => {
    if (!isRunning) {
      endTimeRef.current = null;
      return;
    }

    if (!endTimeRef.current) {
      endTimeRef.current = Date.now() + secondsLeft * 1000;
    }

    const timer = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.round(((endTimeRef.current ?? Date.now()) - Date.now()) / 1000)
      );
      setSecondsLeft(remaining);

      if (remaining === 0) {
        setIsRunning(false);
        endTimeRef.current = null;
        if (soundOn) playSoftChime();

        if (mode === 'focus') {
          setCompletedSessions((prev) => {
            const next = prev + 1;
            const today = new Date().toISOString().slice(0, 10);
            localStorage.setItem('pomodoro_sessions_today', String(next));
            localStorage.setItem('pomodoro_sessions_date', today);
            return next;
          });
        }
      }
    }, 250);

    return () => clearInterval(timer);
  }, [isRunning, mode, soundOn]); // eslint-disable-line react-hooks/exhaustive-deps

  function switchMode(nextMode: Mode) {
    setIsRunning(false);
    endTimeRef.current = null;
    setMode(nextMode);
    setSecondsLeft(
      nextMode === 'focus' ? focusMinutes * 60 : MODE_CONFIG[nextMode].minutes * 60
    );
  }

  function handlePresetFocus(min: number) {
    setFocusMinutes(min);
    if (mode === 'focus') {
      setIsRunning(false);
      endTimeRef.current = null;
      setSecondsLeft(min * 60);
    }
  }

  function handleReset() {
    setIsRunning(false);
    endTimeRef.current = null;
    setSecondsLeft(totalSeconds);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const selectedTask = activeTasks.find((t) => t.id === selectedTaskId);

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {/* KARTU UTAMA TIMER */}
      <div
        className="lg:col-span-2 rounded-3xl p-6 md:p-8 flex flex-col items-center justify-between gap-6 transition-colors duration-500"
        style={{
          background: config.bg,
          color: '#fff',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {/* Mode Tabs */}
        <div
          className="flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-2xl"
          style={{ background: 'rgba(255,255,255,0.08)' }}
        >
          {(Object.keys(MODE_CONFIG) as Mode[]).map((m) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className="px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition"
                style={
                  active
                    ? { background: config.color, color: '#0f2e24' }
                    : { color: 'rgba(255,255,255,0.75)', background: 'transparent' }
                }
              >
                {MODE_CONFIG[m].label}
              </button>
            );
          })}
        </div>

        {/* Circular Gauge Timer */}
        <div className="relative flex items-center justify-center my-2">
          <svg className="w-64 h-64 -rotate-90" viewBox="0 0 260 260">
            {/* Track belakang */}
            <circle
              cx="130"
              cy="130"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="12"
            />
            {/* Progres aktif */}
            <circle
              cx="130"
              cy="130"
              r={radius}
              fill="none"
              stroke={config.color}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{ transition: 'stroke-dashoffset 0.3s ease' }}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <span
              className="text-[11px] font-bold uppercase tracking-widest mb-1"
              style={{ color: config.color }}
            >
              {isRunning ? 'Sedang Berjalan' : secondsLeft === 0 ? 'Selesai!' : 'Siap'}
            </span>
            <div className="text-5xl md:text-6xl font-black tracking-tight tabular-nums">
              {mm}:{ss}
            </div>
            <p className="text-[11px] opacity-75 mt-2 max-w-[170px] leading-snug">
              {selectedTask && mode === 'focus'
                ? selectedTask.title
                : config.desc}
            </p>
          </div>
        </div>

        {/* Tombol Kontrol */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            className="w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer transition hover:scale-105"
            style={{ background: 'rgba(255,255,255,0.1)', color: '#fff' }}
            title={soundOn ? 'Matikan suara' : 'Nyalakan suara'}
            aria-label="Toggle suara"
          >
            {soundOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => setIsRunning((r) => !r)}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl text-sm font-black cursor-pointer transition active:scale-95"
            style={{ background: config.color, color: '#0f2e24' }}
          >
            {isRunning ? (
              <>
                <Pause className="w-5 h-5" /> Jeda
              </>
            ) : (
              <>
                <Play className="w-5 h-5" /> {secondsLeft === totalSeconds ? 'Mulai' : 'Lanjut'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer transition hover:scale-105"
            style={{ background: 'rgba(255,255,255,0.1)', color: '#fff' }}
            title="Reset timer"
            aria-label="Reset timer"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* PANEL SAMPING: PENGATURAN & STATISTIK */}
      <div className="space-y-4">
        {/* Statistik Hari Ini */}
        <div
          className="rounded-2xl p-5 space-y-3"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold">Sesi Fokus Hari Ini</h3>
            <Flame className="w-5 h-5" style={{ color: 'var(--warn)' }} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-black">{completedSessions}</span>
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              sesi selesai ({completedSessions * focusMinutes} menit)
            </span>
          </div>
          <div className="flex gap-1.5 pt-1">
            {Array.from({ length: Math.max(4, completedSessions) }).map((_, i) => (
              <span
                key={i}
                className="h-2 flex-1 rounded-full transition-all"
                style={{
                  background:
                    i < completedSessions ? 'var(--accent)' : 'var(--surface-2)',
                }}
              />
            ))}
          </div>
        </div>

        {/* Pilih Durasi Fokus */}
        <div
          className="rounded-2xl p-5 space-y-3"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div className="flex items-center gap-2">
            <Coffee className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            <h3 className="text-sm font-extrabold">Durasi Fokus (Menit)</h3>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {PRESET_FOCUS.map((min) => {
              const active = focusMinutes === min;
              return (
                <button
                  key={min}
                  type="button"
                  onClick={() => handlePresetFocus(min)}
                  className="py-2 rounded-xl text-xs font-extrabold cursor-pointer transition"
                  style={
                    active
                      ? { background: 'var(--sidebar-bg)', color: 'var(--accent)' }
                      : {
                          background: 'var(--surface-2)',
                          color: 'var(--text-muted)',
                          border: '1px solid var(--border)',
                        }
                  }
                >
                  {min}m
                </button>
              );
            })}
          </div>
        </div>

        {/* Kaitkan dengan Tugas */}
        <div
          className="rounded-2xl p-5 space-y-3"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" style={{ color: 'var(--info)' }} />
            <h3 className="text-sm font-extrabold">Target Tugas Aktif</h3>
          </div>
          <select
            value={selectedTaskId}
            onChange={(e) => setSelectedTaskId(e.target.value)}
            className="w-full rounded-xl px-3 py-2.5 text-xs font-semibold outline-none"
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
            }}
          >
            <option value="">-- Fokus Umum (Tanpa Tugas) --</option>
            {activeTasks.map((t) => (
              <option key={t.id} value={t.id}>
                [{t.priority.toUpperCase()}] {t.title}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
'use client';

import { useEffect, useState } from 'react';

interface AnimatedProgressProps {
  total: number;
  done: number;
  plannerPct: number;
  academicPct: number;
  orgPct: number;
}

export default function AnimatedProgressCard({
  total,
  done,
  plannerPct,
  academicPct,
  orgPct,
}: AnimatedProgressProps) {
  const targetPct = total > 0 ? Math.round((done / total) * 100) : 0;
  const [displayPct, setDisplayPct] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDisplayPct(targetPct);
    }, 120);
    return () => clearTimeout(timer);
  }, [targetPct]);

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (displayPct / 100) * circumference;

  return (
    <section
      className="rounded-2xl p-5 flex flex-col sm:flex-row items-center gap-5"
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      {/* Animasi Lingkaran (Circular Gauge) */}
      <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
        <svg className="w-24 h-24 -rotate-90" viewBox="0 0 84 84">
          <circle
            cx="42"
            cy="42"
            r={radius}
            fill="none"
            stroke="var(--surface-2)"
            strokeWidth="8"
          />
          <circle
            cx="42"
            cy="42"
            r={radius}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-1000 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-black leading-none">{displayPct}%</span>
          <span className="text-[9px] font-bold opacity-60 mt-0.5">TUNTAS</span>
        </div>
      </div>

      {/* Bar dengan Animasi Kilau (Shimmer) */}
      <div className="flex-1 w-full space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold">Progres Penyelesaian Terpadu</h3>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {done} dari {total} total tugas &amp; agenda selesai
            </p>
          </div>
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0"
            style={{ background: 'var(--sidebar-bg)', color: 'var(--accent)' }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full animate-pulse"
              style={{ background: 'var(--accent)' }}
            />
            Live Sync
          </span>
        </div>

        <div
          className="relative w-full h-3 rounded-full overflow-hidden"
          style={{ background: 'var(--surface-2)' }}
        >
          <div
            className="relative h-full rounded-full transition-all duration-1000 ease-out overflow-hidden"
            style={{
              width: `${displayPct}%`,
              background:
                'linear-gradient(90deg, var(--sidebar-bg) 0%, #16a34a 55%, var(--accent) 100%)',
            }}
          >
            <div
              className="absolute inset-0 opacity-45"
              style={{
                background:
                  'linear-gradient(90deg, transparent, rgba(255,255,255,0.75), transparent)',
                animation: 'hubShimmer 2.2s infinite',
              }}
            />
          </div>
        </div>

        {/* Breakdown 3 Sumber */}
        <div className="grid grid-cols-3 gap-2 pt-0.5 text-center">
          {[
            { label: 'Planner', value: plannerPct },
            { label: 'Academic', value: academicPct },
            { label: 'Organisasi', value: orgPct },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl py-1.5 px-2"
              style={{ background: 'var(--surface-2)' }}
            >
              <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                {item.label}
              </div>
              <div className="text-xs font-extrabold">{item.value}%</div>
            </div>
          ))}
        </div>
      </div>

      <style jsx>{`
        @keyframes hubShimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </section>
  );
}
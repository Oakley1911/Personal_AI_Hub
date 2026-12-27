'use client';

import { useEffect, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

type AiContextPrefs = {
  planner: boolean;
  academic: boolean;
  knowledge: boolean;
};

const PREFS_KEY = 'personal_ai_hub_context_prefs_v1';

export default function SettingsHub() {
  const [userEmail, setUserEmail] = useState<string>('-');
  const [googleConnected, setGoogleConnected] = useState(false);
  const [connectingService, setConnectingService] = useState<'Gmail' | 'Google Drive' | null>(null);
  const [prefs, setPrefs] = useState<AiContextPrefs>({
    planner: true,
    academic: true,
    knowledge: true,
  });
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();

    supabase.auth.getUser().then(({ data }) => {
      const user = data.user;
      setUserEmail(user?.email ?? '-');
      const hasGoogleIdentity = Boolean(
        user?.identities?.some((id) => id.provider === 'google')
      );
      if (hasGoogleIdentity) {
        setGoogleConnected(true);
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.provider_token) {
        setGoogleConnected(true);
      }
    });

    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          setPrefs({
            planner: Boolean(parsed.planner),
            academic: Boolean(parsed.academic),
            knowledge: Boolean(parsed.knowledge),
          });
        }
      }
    } catch {
      // Gunakan default jika gagal membaca localStorage
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Abaikan jika penyimpanan penuh
    }
  }, [prefs, loaded]);

  async function handleConnectGoogle(service: 'Gmail' | 'Google Drive') {
    setNotice(null);
    setErrorMsg(null);
    setConnectingService(service);

    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/`,
          scopes: [
            'https://www.googleapis.com/auth/drive.readonly',
            'https://www.googleapis.com/auth/gmail.readonly',
          ].join(' '),
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
          },
        },
      });

      if (error) throw error;
      setNotice(`Mengarahkan ke halaman izin Google untuk ${service}...`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `Gagal menghubungkan ${service}. Pastikan Redirect URL Supabase sudah diatur.`
      );
      setConnectingService(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold">Pengaturan &amp; Integrasi</h2>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Atur sumber data untuk AI Assistant dan integrasi layanan eksternal.
        </p>
      </div>

      {notice && (
        <div
          className="rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2"
          style={{ background: 'var(--info-bg)', color: 'var(--info)' }}
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="font-bold text-sm px-1 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          className="rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2"
          style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="font-bold text-sm px-1 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Bagian Akun */}
      <div
        className="rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3"
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div>
          <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
            Akun Terhubung (Supabase Auth)
          </div>
          <div className="text-sm font-extrabold mt-0.5">{userEmail}</div>
        </div>
        <span
          className="text-[11px] font-bold px-3 py-1 rounded-full"
          style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }}
        >
          Aktif
        </span>
      </div>

      {/* Integrasi Layanan Google */}
      <div className="grid gap-4 md:grid-cols-2">
        {[
          {
            name: 'Gmail' as const,
            icon: '📧',
            desc: 'Izinkan AI membaca email tugas atau pengumuman terbaru.',
          },
          {
            name: 'Google Drive' as const,
            icon: '📁',
            desc: 'Izinkan AI mencari ringkasan dokumen tugas di Drive.',
          },
        ].map((svc) => (
          <div
            key={svc.name}
            className="rounded-2xl p-5 flex flex-col justify-between gap-4"
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{svc.icon}</span>
                  <h3 className="text-sm font-extrabold">{svc.name}</h3>
                </div>
                <span
                  className="text-[10px] font-bold px-2.5 py-0.5 rounded-full"
                  style={
                    googleConnected
                      ? { background: 'var(--ok-bg)', color: 'var(--ok)' }
                      : { background: 'var(--surface-2)', color: 'var(--text-muted)' }
                  }
                >
                  {googleConnected ? 'Terhubung' : 'Belum Terhubung'}
                </span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {svc.desc}
              </p>
            </div>

            <button
              type="button"
              disabled={connectingService !== null}
              onClick={() => handleConnectGoogle(svc.name)}
              className="w-full rounded-xl py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
            >
              {connectingService === svc.name
                ? 'Menghubungkan...'
                : googleConnected
                ? `Perbarui Izin ${svc.name}`
                : `Hubungkan ${svc.name}`}
            </button>
          </div>
        ))}
      </div>

      {/* Preferensi Konteks AI */}
      <div
        className="rounded-2xl p-5 space-y-4"
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div>
          <h3 className="text-sm font-extrabold">Sumber Data untuk AI Assistant</h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Pilih modul internal yang datanya boleh dibaca AI saat menjawab pertanyaanmu.
          </p>
        </div>

        <div className="space-y-2.5">
          {[
            {
              key: 'planner' as const,
              label: 'Daily Planner (Daftar Tugas)',
              desc: 'Membantu AI memprioritaskan tugas harianmu.',
            },
            {
              key: 'academic' as const,
              label: 'Academic Center (Mata Kuliah & Tugas Kuliah)',
              desc: 'Membantu AI mengingat jadwal dan deadline kuliah.',
            },
            {
              key: 'knowledge' as const,
              label: 'Knowledge & Files (Catatan & Ringkasan)',
              desc: 'Membantu AI menjawab berdasarkan materi belajarmu.',
            },
          ].map((item) => {
            const active = prefs[item.key];
            return (
              <div
                key={item.key}
                className="rounded-xl p-3.5 flex items-center justify-between gap-3"
                style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
              >
                <div>
                  <div className="text-xs font-bold">{item.label}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {item.desc}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPrefs((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                  }
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                  style={
                    active
                      ? { background: 'var(--sidebar-bg)', color: 'var(--accent)' }
                      : { background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)' }
                  }
                >
                  {active ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
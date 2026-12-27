'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  LogOut,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

type StartPageOption = 'dashboard' | 'planner' | 'pomodoro' | 'ai';

export default function AccountSettingsPanel() {
  const [email, setEmail] = useState<string>('');
  const [userId, setUserId] = useState<string>('');
  const [lastSignIn, setLastSignIn] = useState<string>('');
  const [copiedId, setCopiedId] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPass, setUpdatingPass] = useState(false);

  const [pomodoroSoundDefault, setPomodoroSoundDefault] = useState(true);
  const [defaultReminderSeconds, setDefaultReminderSeconds] = useState(5);
  const [defaultStartPage, setDefaultStartPage] = useState<StartPageOption>('dashboard');
  const [localCacheCount, setLocalCacheCount] = useState(0);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshLocalCacheCount = () => {
    if (typeof window === 'undefined') return;
    let count = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (
        key &&
        (key.startsWith('task_subtasks_') ||
          key.startsWith('pomodoro_') ||
          key.startsWith('pref_'))
      ) {
        count += 1;
      }
    }
    setLocalCacheCount(count);
  };

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setEmail(data.user.email ?? '');
        setUserId(data.user.id);
        if (data.user.last_sign_in_at) {
          const dt = new Date(data.user.last_sign_in_at);
          if (!Number.isNaN(dt.getTime())) {
            setLastSignIn(
              dt.toLocaleString('id-ID', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            );
          }
        }
      }
    });

    if (typeof window !== 'undefined') {
      const savedSound = localStorage.getItem('pref_pomodoro_sound');
      if (savedSound !== null) {
        setPomodoroSoundDefault(savedSound === 'true');
      }
      const savedDelay = Number(localStorage.getItem('pref_reminder_delay') || '5');
      if (Number.isFinite(savedDelay) && savedDelay > 0) {
        setDefaultReminderSeconds(savedDelay);
      }
      const savedStart = localStorage.getItem('pref_start_page') as StartPageOption | null;
      if (
        savedStart &&
        ['dashboard', 'planner', 'pomodoro', 'ai'].includes(savedStart)
      ) {
        setDefaultStartPage(savedStart);
      }
      refreshLocalCacheCount();
    }
  }, []);

  async function handleCopyUserId() {
    if (!userId) return;
    try {
      await navigator.clipboard.writeText(userId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setErrorMsg('Gagal menyalin User ID.');
    }
  }

  function handleSavePreferences() {
    setErrorMsg(null);
    if (typeof window !== 'undefined') {
      localStorage.setItem('pref_pomodoro_sound', String(pomodoroSoundDefault));
      localStorage.setItem('pref_reminder_delay', String(defaultReminderSeconds));
      localStorage.setItem('pref_start_page', defaultStartPage);
      refreshLocalCacheCount();
    }
    setStatusMsg('Semua preferensi aplikasi berhasil disimpan.');
  }

  async function handleChangePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);

    if (newPassword.length < 6) {
      setErrorMsg('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak sama.');
      return;
    }

    setUpdatingPass(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setConfirmPassword('');
      setStatusMsg('Kata sandi akun berhasil diperbarui.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.'
      );
    } finally {
      setUpdatingPass(false);
    }
  }

  function handleClearLocalCache() {
    setStatusMsg(null);
    setErrorMsg(null);
    if (typeof window === 'undefined') return;

    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (
        key &&
        (key.startsWith('task_subtasks_') ||
          key.startsWith('pomodoro_') ||
          key.startsWith('pref_'))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    setPomodoroSoundDefault(true);
    setDefaultReminderSeconds(5);
    setDefaultStartPage('dashboard');
    setLocalCacheCount(0);
    setStatusMsg('Data cache lokal (sub-tugas, Pomodoro, & preferensi) dibersihkan.');
  }

  async function handleSignOut() {
    const supabase = getSupabaseBrowserClient();
    await supabase.auth.signOut();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* KARTU 1: INFORMASI & SESI AKUN */}
      <div
        className="rounded-2xl p-5 space-y-4"
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }}
            >
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold">Informasi &amp; Sesi Akun</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Detail akun dan status koneksi Supabase
              </p>
            </div>
          </div>
          <span
            className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full"
            style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Aktif
          </span>
        </div>

        <div
          className="rounded-xl p-3.5 space-y-2.5 text-xs"
          style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span style={{ color: 'var(--text-muted)' }}>Email</span>
            <span className="font-bold truncate">{email || 'Memuat...'}</span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span style={{ color: 'var(--text-muted)' }}>User ID</span>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-mono text-[11px] truncate max-w-[150px]">
                {userId || '-'}
              </span>
              {userId && (
                <button
                  type="button"
                  onClick={handleCopyUserId}
                  className="p-1 rounded-md cursor-pointer shrink-0"
                  style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                  title="Salin User ID"
                  aria-label="Salin User ID"
                >
                  {copiedId ? (
                    <Check className="w-3.5 h-3.5" style={{ color: 'var(--ok)' }} />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>

          {lastSignIn && (
            <div className="flex items-center justify-between gap-2">
              <span style={{ color: 'var(--text-muted)' }}>Login Terakhir</span>
              <span className="font-semibold text-[11px]">{lastSignIn}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span style={{ color: 'var(--text-muted)' }}>Data Cache Lokal</span>
            <span className="font-bold text-[11px]">{localCacheCount} entri</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={handleClearLocalCache}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Cache Lokal
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
            style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}
          >
            <LogOut className="w-3.5 h-3.5" /> Keluar Akun
          </button>
        </div>
      </div>

      {/* KARTU 2: GANTI KATA SANDI */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-2xl p-5 space-y-3"
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--info-bg)', color: 'var(--info)' }}
          >
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold">Keamanan &amp; Kata Sandi</h3>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Perbarui kata sandi akunmu kapan saja
            </p>
          </div>
        </div>

        <input
          type="password"
          minLength={6}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="Kata sandi baru (min. 6 karakter)"
          className="w-full rounded-xl px-3 py-2 text-xs outline-none"
          style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
        />

        <input
          type="password"
          minLength={6}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Ulangi kata sandi baru"
          className="w-full rounded-xl px-3 py-2 text-xs outline-none"
          style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
        />

        <button
          type="submit"
          disabled={updatingPass}
          className="w-full rounded-xl py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
          style={{ background: 'var(--sidebar-bg)', color: 'var(--accent)' }}
        >
          {updatingPass ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
        </button>
      </form>

      {/* KARTU 3: PREFERENSI APLIKASI */}
      <div
        className="lg:col-span-2 rounded-2xl p-5 space-y-4"
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}
          >
            <SlidersHorizontal className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold">Preferensi Aplikasi</h3>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Pengaturan bawaan untuk timer, pengingat, dan halaman awal
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label
            className="flex items-center justify-between gap-3 rounded-xl p-3.5 text-xs font-semibold cursor-pointer"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          >
            <span>Suara Lonceng Pomodoro</span>
            <input
              type="checkbox"
              checked={pomodoroSoundDefault}
              onChange={(e) => setPomodoroSoundDefault(e.target.checked)}
              className="w-4 h-4 cursor-pointer"
            />
          </label>

          <div
            className="flex items-center justify-between gap-3 rounded-xl p-3.5 text-xs font-semibold"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          >
            <span>Jeda Pengingat (detik)</span>
            <input
              type="number"
              min={1}
              max={60}
              value={defaultReminderSeconds}
              onChange={(e) =>
                setDefaultReminderSeconds(Math.max(1, Number(e.target.value) || 5))
              }
              className="w-20 rounded-lg px-2.5 py-1 text-xs font-bold text-right outline-none"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
            />
          </div>

          <div
            className="flex items-center justify-between gap-3 rounded-xl p-3.5 text-xs font-semibold"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          >
            <span>Halaman Utama</span>
            <select
              value={defaultStartPage}
              onChange={(e) => setDefaultStartPage(e.target.value as StartPageOption)}
              className="rounded-lg px-2.5 py-1 text-xs font-bold outline-none"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <option value="dashboard">Dashboard</option>
              <option value="planner">Daily Planner</option>
              <option value="pomodoro">Focus Timer</option>
              <option value="ai">AI Assistant</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleSavePreferences}
            className="px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
            style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
          >
            Simpan Preferensi
          </button>

          {statusMsg && (
            <span className="text-xs font-semibold" style={{ color: 'var(--ok)' }}>
              {statusMsg}
            </span>
          )}
          {errorMsg && (
            <span className="text-xs font-semibold" style={{ color: 'var(--danger)' }}>
              {errorMsg}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
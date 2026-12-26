'use client';

import { useCallback, useEffect, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

type IdeaItem = {
  id: string;
  title: string;
  content: string;
  tag: string;
  status: 'draft' | 'active' | 'converted';
};

type IdeaRow = {
  id: string;
  title: string;
  notes: string;
  tag: string;
  status: string;
};

type IdeaWorkspaceProps = {
  onConvertToTask?: (idea: { title: string; notes: string }) => Promise<void> | void;
};

export default function IdeaWorkspace({ onConvertToTask }: IdeaWorkspaceProps) {
  const [ideas, setIdeas] = useState<IdeaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'draft' | 'active' | 'converted'>('all');

  const [title, setTitle] = useState('');
  const [tag, setTag] = useState('Umum');
  const [content, setContent] = useState('');
  const [convertingId, setConvertingId] = useState<string | null>(null);

  const loadIdeas = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) {
        setIdeas([]);
        return;
      }

      const { data, error } = await supabase
        .from('ideas')
        .select('id, title, notes, tag, status')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const mapped: IdeaItem[] = ((data ?? []) as IdeaRow[]).map((row) => ({
        id: row.id,
        title: row.title,
        content: row.notes || '',
        tag: row.tag || 'Umum',
        status:
          row.status === 'active' || row.status === 'converted' || row.status === 'draft'
            ? row.status
            : 'draft',
      }));
      setIdeas(mapped);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat ide dari Supabase.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIdeas();
  }, [loadIdeas]);

  async function handleAddIdea(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error('Kamu belum login.');

      const cleanTag = tag.trim() || 'Umum';
      const { data, error } = await supabase
        .from('ideas')
        .insert({
          user_id: userId,
          title: title.trim(),
          notes: content.trim(),
          tag: cleanTag,
          status: 'draft',
        })
        .select('id')
        .single();

      if (error) throw error;

      const newIdea: IdeaItem = {
        id: data.id,
        title: title.trim(),
        content: content.trim(),
        tag: cleanTag,
        status: 'draft',
      };
      setIdeas((prev) => [newIdea, ...prev]);
      setTitle('');
      setContent('');
      setTag('Umum');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan ide.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConvert(idea: IdeaItem) {
    if (!onConvertToTask) return;
    setConvertingId(idea.id);
    setErrorMsg(null);
    try {
      await onConvertToTask({
        title: idea.title,
        notes: idea.content,
      });

      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase
        .from('ideas')
        .update({ status: 'converted' })
        .eq('id', idea.id);
      if (error) throw error;

      setIdeas((prev) =>
        prev.map((item) =>
          item.id === idea.id ? { ...item, status: 'converted' } : item
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status ide.');
    } finally {
      setConvertingId(null);
    }
  }

  async function handleDeleteIdea(id: string) {
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.from('ideas').delete().eq('id', id);
      if (error) throw error;
      setIdeas((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus ide.');
    }
  }

  const filteredIdeas = ideas.filter((i) =>
    filter === 'all' ? true : i.status === filter
  );

  return (
    <div className="space-y-5">
      {/* Header & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Idea Workspace</h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Tangkap ide cepat dan konversi langsung ke Daily Planner (tersimpan di Supabase).
          </p>
        </div>

        <div
          className="inline-flex gap-1 p-1 rounded-xl"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          {(['all', 'draft', 'active', 'converted'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer capitalize"
              style={
                filter === st
                  ? { background: 'var(--sidebar-bg)', color: 'var(--accent)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              {st === 'all' ? 'Semua' : st}
            </button>
          ))}
        </div>
      </div>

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

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Form Tambah Ide */}
        <form
          onSubmit={handleAddIdea}
          className="rounded-2xl p-5 space-y-3 h-fit"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow)',
          }}
        >
          <h3 className="text-sm font-extrabold">Catat Ide Baru</h3>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul ide..."
            className="w-full rounded-xl px-3 py-2 text-sm outline-none"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          />
          <input
            type="text"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            placeholder="Tag (contoh: Akademik, Proyek)"
            className="w-full rounded-xl px-3 py-2 text-sm outline-none"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          />
          <textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Jelaskan ide singkatmu..."
            className="w-full rounded-xl px-3 py-2 text-sm outline-none"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
            style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
          >
            {saving ? 'Menyimpan...' : '+ Simpan Ide'}
          </button>
        </form>

        {/* Daftar Ide */}
        <div className="lg:col-span-2 grid gap-4 sm:grid-cols-2 h-fit">
          {loading ? (
            <p className="text-xs py-6 sm:col-span-2" style={{ color: 'var(--text-muted)' }}>
              Memuat ide dari Supabase...
            </p>
          ) : filteredIdeas.length === 0 ? (
            <div
              className="sm:col-span-2 rounded-2xl p-8 text-center text-xs"
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text-muted)',
              }}
            >
              Belum ada ide pada filter ini.
            </div>
          ) : (
            filteredIdeas.map((idea) => (
              <div
                key={idea.id}
                className="rounded-2xl p-5 flex flex-col justify-between gap-4"
                style={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  boxShadow: 'var(--shadow)',
                }}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                      style={{ background: 'var(--sidebar-bg)', color: 'var(--accent)' }}
                    >
                      {idea.tag}
                    </span>
                    <span
                      className="text-[11px] font-bold px-2 py-0.5 rounded-full capitalize"
                      style={{
                        background:
                          idea.status === 'converted'
                            ? 'var(--ok-bg)'
                            : 'var(--surface-2)',
                        color:
                          idea.status === 'converted'
                            ? 'var(--ok)'
                            : 'var(--text-muted)',
                      }}
                    >
                      {idea.status}
                    </span>
                  </div>
                  <h4 className="text-sm font-extrabold">{idea.title}</h4>
                  {idea.content && (
                    <p
                      className="text-xs leading-relaxed whitespace-pre-line"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {idea.content}
                    </p>
                  )}
                </div>

                <div
                  className="flex items-center justify-between gap-2 pt-3"
                  style={{ borderTop: '1px solid var(--border)' }}
                >
                  <button
                    type="button"
                    disabled={convertingId === idea.id || !onConvertToTask}
                    onClick={() => handleConvert(idea)}
                    className="text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                    style={{
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {convertingId === idea.id
                      ? 'Mengonversi...'
                      : '→ Konversi ke Tugas'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteIdea(idea.id)}
                    className="text-[11px] font-bold px-2 py-1 rounded-lg cursor-pointer"
                    style={{ color: 'var(--danger)' }}
                  >
                    Hapus
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
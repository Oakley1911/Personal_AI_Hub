'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

type DocItem = {
  id: string;
  name: string;
  folder: string;
  mime: string;
  size: number;
  status: 'indexed' | 'uploaded';
  content: string;
};

type KnowledgeRow = {
  id: string;
  title: string;
  category: string;
  url: string;
  content: string;
};

const DEFAULT_FOLDERS = ['Kuliah', 'Organisasi', 'Riset', 'Pribadi'];

function formatBytes(b = 0) {
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(2)} MB`;
}

export default function KnowledgeFiles() {
  const [folders, setFolders] = useState<string[]>(DEFAULT_FOLDERS);
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [selectedFolder, setSelectedFolder] = useState<string>('Semua');
  const [search, setSearch] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [showFolderInput, setShowFolderInput] = useState(false);

  const [editorContent, setEditorContent] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) {
        setDocs([]);
        return;
      }

      const { data, error } = await supabase
        .from('knowledge_items')
        .select('id, title, category, url, content')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const rows = (data ?? []) as KnowledgeRow[];
      const folderSet = new Set<string>(DEFAULT_FOLDERS);

      const mapped: DocItem[] = rows.map((row) => {
        let mime = 'text/plain';
        let size = row.content.length;
        let status: 'indexed' | 'uploaded' = row.content.trim() ? 'indexed' : 'uploaded';

        if (row.url) {
          try {
            const meta = JSON.parse(row.url);
            if (meta && typeof meta === 'object') {
              mime = meta.mime || mime;
              size = typeof meta.size === 'number' ? meta.size : size;
              status = meta.status === 'indexed' || meta.status === 'uploaded' ? meta.status : status;
            }
          } catch {
            // Gunakan nilai default jika url bukan JSON metadata
          }
        }

        const folderName = row.category || 'Pribadi';
        folderSet.add(folderName);

        return {
          id: row.id,
          name: row.title,
          folder: folderName,
          mime,
          size,
          status,
          content: row.content || '',
        };
      });

      setFolders(Array.from(folderSet));
      setDocs(mapped);
      setSelectedDocId((prev) => {
        if (prev && mapped.some((d) => d.id === prev)) return prev;
        return mapped[0]?.id ?? null;
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat dokumen dari Supabase.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const filteredDocs = docs.filter((d) => {
    if (selectedFolder !== 'Semua' && d.folder !== selectedFolder) return false;
    if (
      search.trim() &&
      !`${d.name} ${d.content}`.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const activeDoc =
    docs.find((d) => d.id === selectedDocId) ?? filteredDocs[0] ?? null;

  useEffect(() => {
    setEditorContent(activeDoc?.content ?? '');
  }, [activeDoc?.id, activeDoc?.content]);

  function handleAddFolder(e: React.FormEvent) {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    if (!folders.includes(clean)) {
      setFolders((prev) => [...prev, clean]);
      setSelectedFolder(clean);
      setNotice(`Folder "${clean}" ditambahkan.`);
    }
    setNewFolderName('');
    setShowFolderInput(false);
  }

  async function saveDocToSupabase(docPayload: Omit<DocItem, 'id'>) {
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error('Kamu belum login.');

      const { data, error } = await supabase
        .from('knowledge_items')
        .insert({
          user_id: userId,
          title: docPayload.name,
          category: docPayload.folder,
          url: JSON.stringify({
            mime: docPayload.mime,
            size: docPayload.size,
            status: docPayload.status,
          }),
          content: docPayload.content,
        })
        .select('id')
        .single();

      if (error) throw error;

      const newDoc: DocItem = { id: data.id, ...docPayload };
      setDocs((prev) => [newDoc, ...prev]);
      setSelectedDocId(newDoc.id);
      setNotice(
        docPayload.status === 'indexed'
          ? `File "${docPayload.name}" berhasil disimpan & terindeks di Supabase.`
          : `Metadata "${docPayload.name}" disimpan. Tempel ringkasannya agar terindeks.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah dokumen.');
    } finally {
      setSaving(false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const isText =
      file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name);
    const targetFolder =
      selectedFolder === 'Semua' ? folders[0] ?? 'Pribadi' : selectedFolder;

    if (isText) {
      const reader = new FileReader();
      reader.onload = () => {
        saveDocToSupabase({
          name: file.name,
          folder: targetFolder,
          mime: file.type || 'text/plain',
          size: file.size,
          status: 'indexed',
          content: String(reader.result ?? ''),
        });
      };
      reader.readAsText(file);
    } else {
      saveDocToSupabase({
        name: file.name,
        folder: targetFolder,
        mime: file.type || 'application/pdf',
        size: file.size,
        status: 'uploaded',
        content: '',
      });
    }
    e.target.value = '';
  }

  async function handleSaveContent() {
    if (!activeDoc) return;
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    const trimmed = editorContent.trim();
    const nextStatus: 'indexed' | 'uploaded' = trimmed ? 'indexed' : 'uploaded';
    const nextSize = editorContent.length;

    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase
        .from('knowledge_items')
        .update({
          content: editorContent,
          url: JSON.stringify({
            mime: activeDoc.mime,
            size: nextSize,
            status: nextStatus,
          }),
        })
        .eq('id', activeDoc.id);

      if (error) throw error;

      setDocs((prev) =>
        prev.map((d) =>
          d.id === activeDoc.id
            ? { ...d, content: editorContent, size: nextSize, status: nextStatus }
            : d
        )
      );
      setNotice(`Isi "${activeDoc.name}" disimpan & diindeks ulang di Supabase.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan isi dokumen.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDoc(id: string) {
    setErrorMsg(null);
    setNotice(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.from('knowledge_items').delete().eq('id', id);
      if (error) throw error;

      const next = docs.filter((d) => d.id !== id);
      setDocs(next);
      if (selectedDocId === id) {
        setSelectedDocId(next[0]?.id ?? null);
      }
      setNotice('Dokumen berhasil dihapus dari Supabase.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus dokumen.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Knowledge &amp; Files</h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Upload file .txt/.md atau simpan ringkasan dokumen (tersimpan di Supabase).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.pdf,image/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => setShowFolderInput((v) => !v)}
            className="px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
            style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
          >
            + Folder
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
            style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
          >
            {saving ? 'Menyimpan...' : '+ Upload File'}
          </button>
        </div>
      </div>

      {notice && (
        <div
          className="rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2"
          style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }}
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-bold text-sm px-1 cursor-pointer">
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
          <button type="button" onClick={() => setErrorMsg(null)} className="font-bold text-sm px-1 cursor-pointer">
            ×
          </button>
        </div>
      )}

      {showFolderInput && (
        <form
          onSubmit={handleAddFolder}
          className="rounded-2xl p-4 flex flex-wrap gap-2 items-center"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          <input
            type="text"
            required
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Nama folder baru (contoh: Skripsi)"
            className="flex-1 min-w-[200px] rounded-xl px-3 py-2 text-xs outline-none"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
            style={{ background: 'var(--sidebar-bg)', color: 'var(--accent)' }}
          >
            Simpan Folder
          </button>
        </form>
      )}

      {/* Filter Folder & Search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {['Semua', ...folders].map((folder) => {
            const active = selectedFolder === folder;
            return (
              <button
                key={folder}
                type="button"
                onClick={() => setSelectedFolder(folder)}
                className="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                style={
                  active
                    ? { background: 'var(--sidebar-bg)', color: 'var(--accent)' }
                    : { background: 'var(--surface)', color: 'var(--text-muted)', border: '1px solid var(--border)' }
                }
              >
                {folder}
              </button>
            );
          })}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari file atau isi..."
          className="rounded-full px-3.5 py-1.5 text-xs outline-none w-full sm:w-56"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        />
      </div>

      {/* Daftar & Editor Dokumen */}
      {loading ? (
        <p className="text-xs py-6" style={{ color: 'var(--text-muted)' }}>
          Memuat dokumen dari Supabase...
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="lg:col-span-2 space-y-2.5">
            {filteredDocs.length === 0 ? (
              <div
                className="rounded-2xl p-8 text-center text-xs"
                style={{
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                Belum ada dokumen di folder ini.
              </div>
            ) : (
              filteredDocs.map((doc) => {
                const active = activeDoc?.id === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedDocId(doc.id)}
                    className="w-full text-left rounded-2xl p-4 space-y-1.5 cursor-pointer transition"
                    style={{
                      background: 'var(--surface)',
                      border: active
                        ? '2px solid var(--accent)'
                        : '1px solid var(--border)',
                      boxShadow: 'var(--shadow)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-extrabold truncate">{doc.name}</div>
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
                        style={
                          doc.status === 'indexed'
                            ? { background: 'var(--ok-bg)', color: 'var(--ok)' }
                            : { background: 'var(--warn-bg)', color: 'var(--warn)' }
                        }
                      >
                        {doc.status}
                      </span>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {doc.folder} • {formatBytes(doc.size)}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div
            className="lg:col-span-3 rounded-2xl p-5 space-y-4 h-fit"
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              boxShadow: 'var(--shadow)',
            }}
          >
            {!activeDoc ? (
              <p className="text-xs py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                Pilih salah satu dokumen di sebelah kiri untuk melihat atau mengedit isinya.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">{activeDoc.name}</h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {activeDoc.folder} • {formatBytes(activeDoc.size)} • Status:{' '}
                      <strong>{activeDoc.status}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc(activeDoc.id)}
                    className="text-xs font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                    style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}
                  >
                    Hapus
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                    Isi / Ringkasan Materi
                  </label>
                  <textarea
                    rows={8}
                    value={editorContent}
                    onChange={(e) => setEditorContent(e.target.value)}
                    placeholder="Tempel teks atau ringkasan dokumen di sini..."
                    className="w-full rounded-xl px-3 py-2.5 text-xs leading-relaxed outline-none"
                    style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                  />
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveContent}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--sidebar-bg)', color: 'var(--accent)' }}
                >
                  {saving ? 'Menyimpan...' : 'Simpan & Indeks Ulang'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
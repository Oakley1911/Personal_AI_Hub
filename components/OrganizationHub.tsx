'use client';

import { useCallback, useEffect, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

type OrgItem = {
  id: string;
  name: string;
  role: string;
  desc: string;
};

type ProjectItem = {
  id: string;
  orgName: string;
  title: string;
  progress: number;
  status: 'active' | 'done';
};

type MeetingItem = {
  id: string;
  orgName: string;
  title: string;
  date: string;
  notes: string;
};

type OrgRow = {
  id: string;
  title: string;
  org_name: string;
  role_or_pic: string;
  due_date: string | null;
  status: string;
  notes: string;
};

export default function OrganizationHub() {
  const [tab, setTab] = useState<'orgs' | 'projects' | 'meetings'>('orgs');
  const [orgs, setOrgs] = useState<OrgItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form Organisasi
  const [oName, setOName] = useState('');
  const [oRole, setORole] = useState('');
  const [oDesc, setODesc] = useState('');

  // Form Proyek
  const [pTitle, setPTitle] = useState('');
  const [pOrgName, setPOrgName] = useState('');
  const [pProgress, setPProgress] = useState(0);

  // Form Notulensi
  const [mTitle, setMTitle] = useState('');
  const [mOrgName, setMOrgName] = useState('');
  const [mDate, setMDate] = useState('');
  const [mNotes, setMNotes] = useState('');

  const loadOrgItems = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) {
        setOrgs([]);
        setProjects([]);
        setMeetings([]);
        return;
      }

      const { data, error } = await supabase
        .from('org_items')
        .select('id, title, org_name, role_or_pic, due_date, status, notes')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const nextOrgs: OrgItem[] = [];
      const nextProjects: ProjectItem[] = [];
      const nextMeetings: MeetingItem[] = [];

      for (const row of (data ?? []) as OrgRow[]) {
        if (row.role_or_pic.startsWith('org:')) {
          nextOrgs.push({
            id: row.id,
            name: row.title,
            role: row.role_or_pic.slice(4) || 'Anggota',
            desc: row.notes || '',
          });
        } else if (row.role_or_pic.startsWith('project:')) {
          const parsedProg = Number(row.role_or_pic.slice(8));
          const progress = Number.isFinite(parsedProg) ? parsedProg : 0;
          nextProjects.push({
            id: row.id,
            orgName: row.org_name || 'Umum',
            title: row.title,
            progress,
            status: progress >= 100 || row.status === 'done' ? 'done' : 'active',
          });
        } else if (row.role_or_pic === 'meeting') {
          nextMeetings.push({
            id: row.id,
            orgName: row.org_name || 'Umum',
            title: row.title,
            date: row.due_date || '-',
            notes: row.notes || '',
          });
        }
      }

      setOrgs(nextOrgs);
      setProjects(nextProjects);
      setMeetings(nextMeetings);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat data organisasi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrgItems();
  }, [loadOrgItems]);

  async function handleAddOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!oName.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error('Kamu belum login.');

      const roleText = oRole.trim() || 'Anggota';
      const { data, error } = await supabase
        .from('org_items')
        .insert({
          user_id: userId,
          title: oName.trim(),
          org_name: oName.trim(),
          role_or_pic: `org:${roleText}`,
          status: 'active',
          notes: oDesc.trim(),
        })
        .select('id')
        .single();

      if (error) throw error;

      setOrgs((prev) => [
        { id: data.id, name: oName.trim(), role: roleText, desc: oDesc.trim() },
        ...prev,
      ]);
      setOName('');
      setORole('');
      setODesc('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan organisasi.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddProject(e: React.FormEvent) {
    e.preventDefault();
    if (!pTitle.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error('Kamu belum login.');

      const prog = Number(pProgress) || 0;
      const orgText = pOrgName.trim() || 'Umum';
      const status = prog >= 100 ? 'done' : 'active';

      const { data, error } = await supabase
        .from('org_items')
        .insert({
          user_id: userId,
          title: pTitle.trim(),
          org_name: orgText,
          role_or_pic: `project:${prog}`,
          status,
          notes: '',
        })
        .select('id')
        .single();

      if (error) throw error;

      setProjects((prev) => [
        { id: data.id, orgName: orgText, title: pTitle.trim(), progress: prog, status },
        ...prev,
      ]);
      setPTitle('');
      setPOrgName('');
      setPProgress(0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan proyek.');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateProjectProgress(project: ProjectItem, val: number) {
    const nextStatus = val >= 100 ? 'done' : 'active';
    setProjects((prev) =>
      prev.map((item) =>
        item.id === project.id ? { ...item, progress: val, status: nextStatus } : item
      )
    );
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase
        .from('org_items')
        .update({
          role_or_pic: `project:${val}`,
          status: nextStatus,
        })
        .eq('id', project.id);
      if (error) throw error;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui progres proyek.');
    }
  }

  async function handleAddMeeting(e: React.FormEvent) {
    e.preventDefault();
    if (!mTitle.trim() || !mNotes.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error('Kamu belum login.');

      const orgText = mOrgName.trim() || 'Umum';
      const { data, error } = await supabase
        .from('org_items')
        .insert({
          user_id: userId,
          title: mTitle.trim(),
          org_name: orgText,
          role_or_pic: 'meeting',
          due_date: mDate || null,
          status: 'done',
          notes: mNotes.trim(),
        })
        .select('id')
        .single();

      if (error) throw error;

      setMeetings((prev) => [
        {
          id: data.id,
          orgName: orgText,
          title: mTitle.trim(),
          date: mDate || '-',
          notes: mNotes.trim(),
        },
        ...prev,
      ]);
      setMTitle('');
      setMOrgName('');
      setMDate('');
      setMNotes('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan notulensi.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(id: string, type: 'org' | 'project' | 'meeting') {
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.from('org_items').delete().eq('id', id);
      if (error) throw error;

      if (type === 'org') setOrgs((prev) => prev.filter((x) => x.id !== id));
      if (type === 'project') setProjects((prev) => prev.filter((x) => x.id !== id));
      if (type === 'meeting') setMeetings((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Sub-tab */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Organization Hub</h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Kelola organisasi, progres proyek, dan notulensi rapat (tersimpan di Supabase).
          </p>
        </div>

        <div
          className="inline-flex gap-1 p-1 rounded-xl"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          {[
            { id: 'orgs', label: `Organisasi (${orgs.length})` },
            { id: 'projects', label: `Proyek (${projects.length})` },
            { id: 'meetings', label: `Notulensi (${meetings.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as 'orgs' | 'projects' | 'meetings')}
              className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
              style={
                tab === item.id
                  ? { background: 'var(--sidebar-bg)', color: 'var(--accent)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              {item.label}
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

      {loading ? (
        <p className="text-xs py-6" style={{ color: 'var(--text-muted)' }}>
          Memuat data Organization Hub dari Supabase...
        </p>
      ) : (
        <>
          {/* Tab Organisasi */}
          {tab === 'orgs' && (
            <div className="grid gap-5 lg:grid-cols-3">
              <form
                onSubmit={handleAddOrg}
                className="rounded-2xl p-5 space-y-3 h-fit"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              >
                <h3 className="text-sm font-extrabold">Tambah Organisasi</h3>
                <input
                  type="text"
                  required
                  value={oName}
                  onChange={(e) => setOName(e.target.value)}
                  placeholder="Nama organisasi / tim..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <input
                  type="text"
                  value={oRole}
                  onChange={(e) => setORole(e.target.value)}
                  placeholder="Peran / Jabatan..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <textarea
                  rows={2}
                  value={oDesc}
                  onChange={(e) => setODesc(e.target.value)}
                  placeholder="Deskripsi singkat..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-xl py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
                >
                  {saving ? 'Menyimpan...' : '+ Simpan Organisasi'}
                </button>
              </form>

              <div className="lg:col-span-2 grid gap-4 sm:grid-cols-2 h-fit">
                {orgs.length === 0 ? (
                  <p className="text-xs py-6 sm:col-span-2 text-center" style={{ color: 'var(--text-muted)' }}>
                    Belum ada organisasi tersimpan.
                  </p>
                ) : (
                  orgs.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-2xl p-5 space-y-2"
                      style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                          style={{ background: 'var(--sidebar-bg)', color: 'var(--accent)' }}
                        >
                          {o.role}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(o.id, 'org')}
                          className="text-xs font-bold cursor-pointer"
                          style={{ color: 'var(--danger)' }}
                        >
                          Hapus
                        </button>
                      </div>
                      <h4 className="text-sm font-extrabold">{o.name}</h4>
                      {o.desc && (
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                          {o.desc}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tab Proyek */}
          {tab === 'projects' && (
            <div className="grid gap-5 lg:grid-cols-3">
              <form
                onSubmit={handleAddProject}
                className="rounded-2xl p-5 space-y-3 h-fit"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              >
                <h3 className="text-sm font-extrabold">Tambah Proyek</h3>
                <input
                  type="text"
                  required
                  value={pTitle}
                  onChange={(e) => setPTitle(e.target.value)}
                  placeholder="Nama proyek..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <input
                  type="text"
                  value={pOrgName}
                  onChange={(e) => setPOrgName(e.target.value)}
                  placeholder="Nama organisasi / tim (ketik bebas)..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                    <span>Progres awal</span>
                    <span>{pProgress}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={pProgress}
                    onChange={(e) => setPProgress(Number(e.target.value))}
                    className="w-full cursor-pointer"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-xl py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
                >
                  {saving ? 'Menyimpan...' : '+ Simpan Proyek'}
                </button>
              </form>

              <div className="lg:col-span-2 space-y-3">
                {projects.length === 0 ? (
                  <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                    Belum ada proyek tersimpan.
                  </p>
                ) : (
                  projects.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl p-5 space-y-3"
                      style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-extrabold">{p.title}</h4>
                          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            {p.orgName || 'Umum'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(p.id, 'project')}
                          className="text-xs font-bold px-2 py-1 rounded-lg cursor-pointer"
                          style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}
                        >
                          Hapus
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs font-bold">
                          <span>Progres</span>
                          <span>{p.progress}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={p.progress}
                          onChange={(e) => handleUpdateProjectProgress(p, Number(e.target.value))}
                          className="w-full cursor-pointer"
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tab Notulensi Rapat */}
          {tab === 'meetings' && (
            <div className="grid gap-5 lg:grid-cols-3">
              <form
                onSubmit={handleAddMeeting}
                className="rounded-2xl p-5 space-y-3 h-fit"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              >
                <h3 className="text-sm font-extrabold">Tambah Notulensi Rapat</h3>
                <input
                  type="text"
                  required
                  value={mTitle}
                  onChange={(e) => setMTitle(e.target.value)}
                  placeholder="Judul rapat..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <input
                  type="text"
                  value={mOrgName}
                  onChange={(e) => setMOrgName(e.target.value)}
                  placeholder="Nama organisasi / tim (ketik bebas)..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <input
                  type="date"
                  value={mDate}
                  onChange={(e) => setMDate(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <textarea
                  rows={4}
                  required
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  placeholder="Poin keputusan, PIC, dan tindak lanjut..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-xl py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
                >
                  {saving ? 'Menyimpan...' : '+ Simpan Notulensi'}
                </button>
              </form>

              <div className="lg:col-span-2 grid gap-4 sm:grid-cols-2 h-fit">
                {meetings.length === 0 ? (
                  <p className="text-xs py-6 sm:col-span-2 text-center" style={{ color: 'var(--text-muted)' }}>
                    Belum ada notulensi tersimpan.
                  </p>
                ) : (
                  meetings.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-2xl p-5 space-y-2"
                      style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-extrabold">{m.title}</h4>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {m.orgName || 'Umum'} • {m.date}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(m.id, 'meeting')}
                          className="text-xs font-bold cursor-pointer"
                          style={{ color: 'var(--danger)' }}
                        >
                          Hapus
                        </button>
                      </div>
                      <p className="text-xs whitespace-pre-line leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        {m.notes}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
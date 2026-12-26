'use client';

import { useCallback, useEffect, useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

type Course = {
  id: string;
  code: string;
  name: string;
  lecturer: string;
  semester: string;
  desc: string;
};

type Assignment = {
  id: string;
  courseId: string;
  title: string;
  deadline: string;
  priority: 'low' | 'medium' | 'high';
  status: 'todo' | 'in_progress' | 'done';
};

type StudyNote = {
  id: string;
  courseId: string;
  title: string;
  content: string;
};

type AcademicRow = {
  id: string;
  title: string;
  course: string;
  category: string;
  due_date: string | null;
  status: string;
  notes: string;
};

export default function AcademicCenter() {
  const [tab, setTab] = useState<'courses' | 'assignments' | 'notes'>('courses');
  const [courses, setCourses] = useState<Course[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form states
  const [cCode, setCCode] = useState('');
  const [cName, setCName] = useState('');
  const [cLecturer, setCLecturer] = useState('');
  const [cDesc, setCDesc] = useState('');

  const [aTitle, setATitle] = useState('');
  const [aCourseId, setACourseId] = useState('');
  const [aDeadline, setADeadline] = useState('');
  const [aPriority, setAPriority] = useState<'low' | 'medium' | 'high'>('medium');

  const [nTitle, setNTitle] = useState('');
  const [nCourseId, setNCourseId] = useState('');
  const [nContent, setNContent] = useState('');

  const loadAcademicItems = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) {
        setCourses([]);
        setAssignments([]);
        setNotes([]);
        return;
      }

      const { data, error } = await supabase
        .from('academic_items')
        .select('id, title, course, category, due_date, status, notes')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const rows = (data ?? []) as AcademicRow[];
      const nextCourses: Course[] = [];
      const nextAssignments: Assignment[] = [];
      const nextNotes: StudyNote[] = [];

      for (const row of rows) {
        if (row.category === 'course') {
          let lecturer = '-';
          let semester = 'Semester 5';
          let desc = row.notes;
          try {
            const meta = JSON.parse(row.notes);
            if (meta && typeof meta === 'object') {
              lecturer = meta.lecturer || '-';
              semester = meta.semester || 'Semester 5';
              desc = meta.desc || '';
            }
          } catch {
            // Biarkan desc sebagai teks biasa jika bukan JSON
          }
          nextCourses.push({
            id: row.id,
            code: row.course,
            name: row.title,
            lecturer,
            semester,
            desc,
          });
        } else if (row.category === 'assignment') {
          let priority: 'low' | 'medium' | 'high' = 'medium';
          try {
            const meta = JSON.parse(row.notes);
            if (meta?.priority === 'low' || meta?.priority === 'high' || meta?.priority === 'medium') {
              priority = meta.priority;
            }
          } catch {
            // Gunakan default medium
          }
          const status =
            row.status === 'done' || row.status === 'in_progress' || row.status === 'todo'
              ? row.status
              : 'todo';
          nextAssignments.push({
            id: row.id,
            courseId: row.course,
            title: row.title,
            deadline: row.due_date || '-',
            priority,
            status,
          });
        } else if (row.category === 'note') {
          nextNotes.push({
            id: row.id,
            courseId: row.course,
            title: row.title,
            content: row.notes,
          });
        }
      }

      setCourses(nextCourses);
      setAssignments(nextAssignments);
      setNotes(nextNotes);
      setACourseId((prev) => prev || nextCourses[0]?.id || '');
      setNCourseId((prev) => prev || nextCourses[0]?.id || '');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat data akademik.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAcademicItems();
  }, [loadAcademicItems]);

  async function handleAddCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!cCode.trim() || !cName.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error('Kamu belum login.');

      const payloadNotes = JSON.stringify({
        lecturer: cLecturer.trim() || '-',
        semester: 'Semester 5',
        desc: cDesc.trim(),
      });

      const { data, error } = await supabase
        .from('academic_items')
        .insert({
          user_id: userId,
          category: 'course',
          course: cCode.trim().toUpperCase(),
          title: cName.trim(),
          status: 'active',
          notes: payloadNotes,
        })
        .select('id')
        .single();

      if (error) throw error;

      const newCourse: Course = {
        id: data.id,
        code: cCode.trim().toUpperCase(),
        name: cName.trim(),
        lecturer: cLecturer.trim() || '-',
        semester: 'Semester 5',
        desc: cDesc.trim(),
      };
      setCourses((prev) => [newCourse, ...prev]);
      setACourseId((prev) => prev || newCourse.id);
      setNCourseId((prev) => prev || newCourse.id);
      setCCode('');
      setCName('');
      setCLecturer('');
      setCDesc('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan mata kuliah.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!aTitle.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error('Kamu belum login.');

      const targetCourseId = aCourseId || courses[0]?.id || '';
      const { data, error } = await supabase
        .from('academic_items')
        .insert({
          user_id: userId,
          category: 'assignment',
          course: targetCourseId,
          title: aTitle.trim(),
          due_date: aDeadline || null,
          status: 'todo',
          notes: JSON.stringify({ priority: aPriority }),
        })
        .select('id')
        .single();

      if (error) throw error;

      const newAsg: Assignment = {
        id: data.id,
        courseId: targetCourseId,
        title: aTitle.trim(),
        deadline: aDeadline || '-',
        priority: aPriority,
        status: 'todo',
      };
      setAssignments((prev) => [newAsg, ...prev]);
      setATitle('');
      setADeadline('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan tugas kuliah.');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateAssignmentStatus(id: string, nextStatus: Assignment['status']) {
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase
        .from('academic_items')
        .update({ status: nextStatus })
        .eq('id', id);
      if (error) throw error;
      setAssignments((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status: nextStatus } : item))
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status.');
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!nTitle.trim() || !nContent.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error('Kamu belum login.');

      const targetCourseId = nCourseId || courses[0]?.id || '';
      const { data, error } = await supabase
        .from('academic_items')
        .insert({
          user_id: userId,
          category: 'note',
          course: targetCourseId,
          title: nTitle.trim(),
          status: 'active',
          notes: nContent.trim(),
        })
        .select('id')
        .single();

      if (error) throw error;

      const newNote: StudyNote = {
        id: data.id,
        courseId: targetCourseId,
        title: nTitle.trim(),
        content: nContent.trim(),
      };
      setNotes((prev) => [newNote, ...prev]);
      setNTitle('');
      setNContent('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan catatan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(id: string, type: 'course' | 'assignment' | 'note') {
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.from('academic_items').delete().eq('id', id);
      if (error) throw error;

      if (type === 'course') setCourses((prev) => prev.filter((x) => x.id !== id));
      if (type === 'assignment') setAssignments((prev) => prev.filter((x) => x.id !== id));
      if (type === 'note') setNotes((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus data.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Sub-tab Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Academic Center</h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Kelola mata kuliah, tugas kuliah, dan catatan belajar (tersimpan di Supabase).
          </p>
        </div>

        <div
          className="inline-flex gap-1 p-1 rounded-xl"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
        >
          {[
            { id: 'courses', label: `Mata Kuliah (${courses.length})` },
            { id: 'assignments', label: `Tugas (${assignments.length})` },
            { id: 'notes', label: `Catatan (${notes.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as 'courses' | 'assignments' | 'notes')}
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
          Memuat data Academic Center dari Supabase...
        </p>
      ) : (
        <>
          {/* Tab Mata Kuliah */}
          {tab === 'courses' && (
            <div className="grid gap-5 lg:grid-cols-3">
              <form
                onSubmit={handleAddCourse}
                className="rounded-2xl p-5 space-y-3 h-fit"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              >
                <h3 className="text-sm font-extrabold">Tambah Mata Kuliah</h3>
                <input
                  type="text"
                  required
                  value={cCode}
                  onChange={(e) => setCCode(e.target.value)}
                  placeholder="Kode (contoh: IF309)"
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <input
                  type="text"
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="Nama Mata Kuliah"
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <input
                  type="text"
                  value={cLecturer}
                  onChange={(e) => setCLecturer(e.target.value)}
                  placeholder="Dosen pengampu"
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <textarea
                  rows={2}
                  value={cDesc}
                  onChange={(e) => setCDesc(e.target.value)}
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
                  {saving ? 'Menyimpan...' : '+ Simpan Mata Kuliah'}
                </button>
              </form>

              <div className="lg:col-span-2 grid gap-4 sm:grid-cols-2 h-fit">
                {courses.length === 0 ? (
                  <p className="text-xs py-6 sm:col-span-2 text-center" style={{ color: 'var(--text-muted)' }}>
                    Belum ada mata kuliah tersimpan.
                  </p>
                ) : (
                  courses.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-2xl p-5 space-y-2"
                      style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                          style={{ background: 'var(--sidebar-bg)', color: 'var(--accent)' }}
                        >
                          {c.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(c.id, 'course')}
                          className="text-xs font-bold cursor-pointer"
                          style={{ color: 'var(--danger)' }}
                        >
                          Hapus
                        </button>
                      </div>
                      <h4 className="text-sm font-extrabold">{c.name}</h4>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {c.lecturer} • {c.semester}
                      </div>
                      {c.desc && (
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                          {c.desc}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tab Tugas Kuliah */}
          {tab === 'assignments' && (
            <div className="grid gap-5 lg:grid-cols-3">
              <form
                onSubmit={handleAddAssignment}
                className="rounded-2xl p-5 space-y-3 h-fit"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              >
                <h3 className="text-sm font-extrabold">Tambah Tugas Kuliah</h3>
                <input
                  type="text"
                  required
                  value={aTitle}
                  onChange={(e) => setATitle(e.target.value)}
                  placeholder="Judul tugas kuliah..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <select
                  value={aCourseId}
                  onChange={(e) => setACourseId(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                >
                  <option value="">Umum</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={aDeadline}
                  onChange={(e) => setADeadline(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <select
                  value={aPriority}
                  onChange={(e) => setAPriority(e.target.value as 'low' | 'medium' | 'high')}
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                >
                  <option value="low">Prioritas Rendah</option>
                  <option value="medium">Prioritas Sedang</option>
                  <option value="high">Prioritas Tinggi</option>
                </select>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-xl py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
                >
                  {saving ? 'Menyimpan...' : '+ Simpan Tugas Kuliah'}
                </button>
              </form>

              <div
                className="lg:col-span-2 rounded-2xl p-5 space-y-3"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              >
                <h3 className="text-sm font-extrabold">Daftar Tugas Kuliah</h3>
                {assignments.length === 0 ? (
                  <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                    Belum ada tugas kuliah.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {assignments.map((a) => {
                      const crs = courses.find((c) => c.id === a.courseId);
                      return (
                        <li
                          key={a.id}
                          className="rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
                          style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                        >
                          <div>
                            <div className="text-sm font-bold">{a.title}</div>
                            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                              {crs ? `${crs.code} • ${crs.name}` : 'Umum'} | Deadline: {a.deadline}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              value={a.status}
                              onChange={(e) =>
                                handleUpdateAssignmentStatus(a.id, e.target.value as Assignment['status'])
                              }
                              className="rounded-lg px-2 py-1 text-xs font-semibold outline-none"
                              style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                            >
                              <option value="todo">Todo</option>
                              <option value="in_progress">Dikerjakan</option>
                              <option value="done">Selesai</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(a.id, 'assignment')}
                              className="text-xs font-bold px-2 py-1 rounded-lg cursor-pointer"
                              style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}
                            >
                              Hapus
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Tab Catatan Belajar */}
          {tab === 'notes' && (
            <div className="grid gap-5 lg:grid-cols-3">
              <form
                onSubmit={handleAddNote}
                className="rounded-2xl p-5 space-y-3 h-fit"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              >
                <h3 className="text-sm font-extrabold">Tambah Catatan Belajar</h3>
                <input
                  type="text"
                  required
                  value={nTitle}
                  onChange={(e) => setNTitle(e.target.value)}
                  placeholder="Judul catatan..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <select
                  value={nCourseId}
                  onChange={(e) => setNCourseId(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                >
                  <option value="">Umum</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={4}
                  required
                  value={nContent}
                  onChange={(e) => setNContent(e.target.value)}
                  placeholder="Tulis ringkasan materi..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-xl py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
                >
                  {saving ? 'Menyimpan...' : '+ Simpan Catatan'}
                </button>
              </form>

              <div className="lg:col-span-2 grid gap-4 sm:grid-cols-2 h-fit">
                {notes.length === 0 ? (
                  <p className="text-xs py-6 sm:col-span-2 text-center" style={{ color: 'var(--text-muted)' }}>
                    Belum ada catatan belajar tersimpan.
                  </p>
                ) : (
                  notes.map((n) => {
                    const crs = courses.find((c) => c.id === n.courseId);
                    return (
                      <div
                        key={n.id}
                        className="rounded-2xl p-5 space-y-2"
                        style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-extrabold">{n.title}</h4>
                            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {crs ? crs.name : 'Umum'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(n.id, 'note')}
                            className="text-xs font-bold cursor-pointer"
                            style={{ color: 'var(--danger)' }}
                          >
                            Hapus
                          </button>
                        </div>
                        <p className="text-xs whitespace-pre-line leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                          {n.content}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
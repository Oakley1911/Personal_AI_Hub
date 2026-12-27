'use client';

import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Bell,
  CalendarPlus,
  Check,
  CheckSquare,
  Clock,
  Copy,
  FileText,
  FolderOpen,
  Globe,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  ListTodo,
  Menu,
  Moon,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { taskSchema, workspaceSchema } from '@/lib/validation';
import { scheduleTaskReminder, openInGoogleCalendar } from '@/lib/nativeActions';
import AcademicCenter from '@/components/AcademicCenter';
import AnimatedProgressCard from '@/components/AnimatedProgressCard';
import DataBackupCard from '@/components/DataBackupCard';
import IdeaWorkspace from '@/components/IdeaWorkspace';
import KnowledgeFiles from '@/components/KnowledgeFiles';
import OrganizationHub from '@/components/OrganizationHub';
import PomodoroTimer from '@/components/PomodoroTimer';
import SettingsHub from '@/components/SettingsHub';

type WorkspaceItem = {
  id: string;
  name: string;
  description: string;
  created_at: string;
};

type TaskItem = {
  id: string;
  workspace_id: string;
  title: string;
  notes: string;
  status: 'todo' | 'in_progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  due_date: string | null;
  created_at: string;
};

type SubtaskItem = {
  id: string;
  text: string;
  done: boolean;
};

type AiLogItem = {
  id: string;
  workspace_id: string;
  prompt: string;
  response: string;
  created_at: string;
};

type PageId =
  | 'dashboard'
  | 'academic'
  | 'files'
  | 'ideas'
  | 'org'
  | 'planner'
  | 'pomodoro'
  | 'ai'
  | 'settings';

const QUICK_PROMPTS = [
  'Prioritaskan tugas yang belum selesai dan buatkan rencana 3 langkah.',
  'Buatkan jadwal belajar singkat hari ini berdasarkan daftar tugas di atas.',
  'Apa satu tugas paling penting yang sebaiknya saya selesaikan duluan?',
];

const PRIORITY_WEIGHT: Record<'low' | 'medium' | 'high', number> = {
  high: 3,
  medium: 2,
  low: 1,
};

function toDatetimeLocalValue(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function HomePage() {
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [page, setPage] = useState<PageId>('dashboard');

  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('');
  const [wsName, setWsName] = useState('');
  const [wsDescription, setWsDescription] = useState('');
  const [wsLoading, setWsLoading] = useState(false);
  const [wsSaving, setWsSaving] = useState(false);
  const [showNewWsForm, setShowNewWsForm] = useState(false);

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [taskPriority, setTaskPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskFilter, setTaskFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [taskSort, setTaskSort] = useState<'newest' | 'deadline' | 'priority'>('newest');
  const [taskSearch, setTaskSearch] = useState('');
  const [tasksLoading, setTasksLoading] = useState(false);
  const [taskSaving, setTaskSaving] = useState(false);

  // State Sub-Tugas (disimpan di localStorage agar tidak perlu ubah skema Supabase)
  const [subtasksMap, setSubtasksMap] = useState<Record<string, SubtaskItem[]>>({});
  const [openSubtaskTaskId, setOpenSubtaskTaskId] = useState<string | null>(null);
  const [newSubtaskText, setNewSubtaskText] = useState('');

  // State untuk Edit Tugas inline
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPriority, setEditPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [editDueDate, setEditDueDate] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiAsking, setAiAsking] = useState(false);
  const [aiLogs, setAiLogs] = useState<AiLogItem[]>([]);
  const [aiLogsLoading, setAiLogsLoading] = useState(false);
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);

  // State untuk Upload File Tugas (PDF, DOCX, TXT, dll) & Riset Google
  const [aiFileName, setAiFileName] = useState('');
  const [aiFileContent, setAiFileContent] = useState('');
  const [aiUseSearch, setAiUseSearch] = useState(false);

  // State ringkasan gabungan dari Academic Center & Organization Hub
  const [academicTotal, setAcademicTotal] = useState(0);
  const [academicDone, setAcademicDone] = useState(0);
  const [orgProjectCount, setOrgProjectCount] = useState(0);
  const [orgProjectDone, setOrgProjectDone] = useState(0);
  const [orgAvgProgress, setOrgAvgProgress] = useState(0);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Muat sub-tugas dari localStorage saat daftar tugas berubah
  useEffect(() => {
    if (typeof window === 'undefined' || tasks.length === 0) return;
    const loaded: Record<string, SubtaskItem[]> = {};
    for (const t of tasks) {
      const raw = localStorage.getItem(`task_subtasks_${t.id}`);
      if (raw) {
        try {
          loaded[t.id] = JSON.parse(raw) as SubtaskItem[];
        } catch {
          loaded[t.id] = [];
        }
      }
    }
    setSubtasksMap(loaded);
  }, [tasks]);

  function saveSubtasks(taskId: string, list: SubtaskItem[]) {
    setSubtasksMap((prev) => ({ ...prev, [taskId]: list }));
    if (typeof window !== 'undefined') {
      localStorage.setItem(`task_subtasks_${taskId}`, JSON.stringify(list));
    }
  }

  function handleAddSubtask(taskId: string) {
    const clean = newSubtaskText.trim();
    if (!clean) return;
    const current = subtasksMap[taskId] ?? [];
    saveSubtasks(taskId, [
      ...current,
      { id: `${Date.now()}`, text: clean, done: false },
    ]);
    setNewSubtaskText('');
  }

  function handleToggleSubtask(taskId: string, subId: string) {
    const current = subtasksMap[taskId] ?? [];
    saveSubtasks(
      taskId,
      current.map((s) => (s.id === subId ? { ...s, done: !s.done } : s))
    );
  }

  function handleDeleteSubtask(taskId: string, subId: string) {
    const current = subtasksMap[taskId] ?? [];
    saveSubtasks(
      taskId,
      current.filter((s) => s.id !== subId)
    );
  }

  const loadWorkspaces = useCallback(async (userId: string) => {
    setWsLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from('workspaces')
        .select('id, name, description, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      const list = data ?? [];
      setWorkspaces(list);
      setSelectedWorkspaceId((prev) => {
        if (prev && list.some((item) => item.id === prev)) return prev;
        return list[0]?.id ?? '';
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat workspace.');
    } finally {
      setWsLoading(false);
    }
  }, []);

  const loadTasks = useCallback(async (workspaceId: string) => {
    if (!workspaceId) {
      setTasks([]);
      return;
    }
    setTasksLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from('tasks')
        .select('id, workspace_id, title, notes, status, priority, due_date, created_at')
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setTasks((data ?? []) as TaskItem[]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat tugas.');
    } finally {
      setTasksLoading(false);
    }
  }, []);

  const loadAiLogs = useCallback(async (workspaceId: string) => {
    if (!workspaceId) {
      setAiLogs([]);
      return;
    }
    setAiLogsLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from('ai_logs')
        .select('id, workspace_id, prompt, response, created_at')
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) {
        setAiLogs([]);
        return;
      }
      setAiLogs((data ?? []) as AiLogItem[]);
    } catch {
      setAiLogs([]);
    } finally {
      setAiLogsLoading(false);
    }
  }, []);

  const loadDashboardSummary = useCallback(async (userId: string) => {
    try {
      const supabase = getSupabaseBrowserClient();

      // 1. Ambil tugas kuliah dari academic_items
      const { data: academicData } = await supabase
        .from('academic_items')
        .select('id, status')
        .eq('user_id', userId)
        .eq('category', 'assignment');

      const assignments = academicData ?? [];
      setAcademicTotal(assignments.length);
      setAcademicDone(assignments.filter((a) => a.status === 'done').length);

      // 2. Ambil proyek organisasi dari org_items
      const { data: orgData } = await supabase
        .from('org_items')
        .select('id, role_or_pic, status')
        .eq('user_id', userId);

      const projects = (orgData ?? []).filter((row) =>
        row.role_or_pic?.startsWith('project:')
      );
      setOrgProjectCount(projects.length);

      if (projects.length === 0) {
        setOrgProjectDone(0);
        setOrgAvgProgress(0);
      } else {
        let sumPct = 0;
        let doneProj = 0;
        for (const p of projects) {
          const val = Number(p.role_or_pic.slice(8));
          const pct = Number.isFinite(val) ? Math.min(100, Math.max(0, val)) : 0;
          sumPct += pct;
          if (pct >= 100 || p.status === 'done') doneProj += 1;
        }
        setOrgProjectDone(doneProj);
        setOrgAvgProgress(Math.round(sumPct / projects.length));
      }
    } catch {
      // Abaikan error ringkasan agar halaman utama tetap berjalan
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();

    supabase.auth.getUser().then(({ data }) => {
      const currentUser = data.user ?? null;
      setUser(currentUser);
      setLoading(false);
      if (currentUser) {
        loadWorkspaces(currentUser.id);
        loadDashboardSummary(currentUser.id);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        loadWorkspaces(currentUser.id);
        loadDashboardSummary(currentUser.id);
      } else {
        setWorkspaces([]);
        setSelectedWorkspaceId('');
        setTasks([]);
        setAiLogs([]);
        setAcademicTotal(0);
        setAcademicDone(0);
        setOrgProjectCount(0);
        setOrgProjectDone(0);
        setOrgAvgProgress(0);
      }
    });

    return () => subscription.unsubscribe();
  }, [loadWorkspaces, loadDashboardSummary]);

  useEffect(() => {
    if (user && selectedWorkspaceId) {
      loadTasks(selectedWorkspaceId);
      loadAiLogs(selectedWorkspaceId);
    } else {
      setTasks([]);
      setAiLogs([]);
    }
  }, [user, selectedWorkspaceId, loadTasks, loadAiLogs]);

  // Refresh data Academic & Organisasi setiap kali kembali ke Dashboard
  useEffect(() => {
    if (user && page === 'dashboard') {
      loadDashboardSummary(user.id);
    }
  }, [user, page, loadDashboardSummary]);

  async function handleAuthSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const supabase = getSupabaseBrowserClient();
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        setMessage('Berhasil masuk ke akun.');
      } else {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        setMessage('Pendaftaran terkirim. Cek email jika konfirmasi diaktifkan.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setErrorMsg(null);
    setMessage(null);
    const supabase = getSupabaseBrowserClient();
    await supabase.auth.signOut();
  }

  async function handleCreateWorkspace(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);
    setMessage(null);

    const parsed = workspaceSchema.safeParse({
      name: wsName,
      description: wsDescription,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Input workspace tidak valid.');
      return;
    }

    setWsSaving(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from('workspaces')
        .insert({
          user_id: user.id,
          name: parsed.data.name,
          description: parsed.data.description,
        })
        .select('id, name, description, created_at')
        .single();

      if (error) throw error;
      setWorkspaces((prev) => [...prev, data]);
      setSelectedWorkspaceId(data.id);
      setWsName('');
      setWsDescription('');
      setShowNewWsForm(false);
      setMobileMenuOpen(false);
      setMessage(`Workspace "${data.name}" berhasil dibuat.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat workspace.');
    } finally {
      setWsSaving(false);
    }
  }

  async function handleDeleteWorkspace(ws: WorkspaceItem) {
    setErrorMsg(null);
    setMessage(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.from('workspaces').delete().eq('id', ws.id);
      if (error) throw error;

      const nextList = workspaces.filter((item) => item.id !== ws.id);
      setWorkspaces(nextList);
      setSelectedWorkspaceId(nextList[0]?.id ?? '');
      setMessage(`Workspace "${ws.name}" dihapus.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus workspace.');
    }
  }

  async function handleCreateTask(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user || !selectedWorkspaceId) return;
    setErrorMsg(null);
    setMessage(null);

    const dueIso = taskDueDate ? new Date(taskDueDate).toISOString() : null;

    const parsed = taskSchema.safeParse({
      workspace_id: selectedWorkspaceId,
      title: taskTitle,
      notes: taskNotes,
      status: 'todo',
      priority: taskPriority,
      due_date: dueIso,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Input tugas tidak valid.');
      return;
    }

    setTaskSaving(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from('tasks')
        .insert({
          workspace_id: parsed.data.workspace_id,
          user_id: user.id,
          title: parsed.data.title,
          notes: parsed.data.notes,
          status: parsed.data.status,
          priority: parsed.data.priority,
          due_date: parsed.data.due_date,
        })
        .select('id, workspace_id, title, notes, status, priority, due_date, created_at')
        .single();

      if (error) throw error;
      setTasks((prev) => [data as TaskItem, ...prev]);
      setTaskTitle('');
      setTaskNotes('');
      setTaskPriority('medium');
      setTaskDueDate('');
      setMessage(`Tugas "${data.title}" ditambahkan.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambahkan tugas.');
    } finally {
      setTaskSaving(false);
    }
  }

  function startEditTask(task: TaskItem) {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditNotes(task.notes ?? '');
    setEditPriority(task.priority);
    setEditDueDate(toDatetimeLocalValue(task.due_date));
  }

  async function handleSaveEditTask(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingTaskId || !editTitle.trim()) return;
    setErrorMsg(null);
    setEditSaving(true);
    try {
      const dueIso = editDueDate ? new Date(editDueDate).toISOString() : null;
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase
        .from('tasks')
        .update({
          title: editTitle.trim(),
          notes: editNotes.trim(),
          priority: editPriority,
          due_date: dueIso,
        })
        .eq('id', editingTaskId);
      if (error) throw error;
      setTasks((prev) =>
        prev.map((item) =>
          item.id === editingTaskId
            ? {
                ...item,
                title: editTitle.trim(),
                notes: editNotes.trim(),
                priority: editPriority,
                due_date: dueIso,
              }
            : item
        )
      );
      setEditingTaskId(null);
      setMessage('Tugas berhasil diperbarui.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan perubahan tugas.');
    } finally {
      setEditSaving(false);
    }
  }

  async function handleConvertIdeaToTask(idea: { title: string; notes: string }) {
    if (!user || !selectedWorkspaceId) {
      setErrorMsg('Pilih atau buat workspace terlebih dahulu sebelum mengonversi ide.');
      return;
    }
    setErrorMsg(null);
    setMessage(null);

    const parsed = taskSchema.safeParse({
      workspace_id: selectedWorkspaceId,
      title: idea.title,
      notes: idea.notes,
      status: 'todo',
      priority: 'medium',
      due_date: null,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Input ide tidak valid untuk tugas.');
      return;
    }

    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase
        .from('tasks')
        .insert({
          workspace_id: parsed.data.workspace_id,
          user_id: user.id,
          title: parsed.data.title,
          notes: parsed.data.notes,
          status: parsed.data.status,
          priority: parsed.data.priority,
          due_date: parsed.data.due_date,
        })
        .select('id, workspace_id, title, notes, status, priority, due_date, created_at')
        .single();

      if (error) throw error;
      setTasks((prev) => [data as TaskItem, ...prev]);
      setMessage(`Ide "${data.title}" berhasil dikonversi ke tugas di Daily Planner.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengonversi ide ke tugas.');
    }
  }

  async function handleToggleTaskStatus(task: TaskItem) {
    setErrorMsg(null);
    const nextStatus = task.status === 'done' ? 'todo' : 'done';
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase
        .from('tasks')
        .update({ status: nextStatus })
        .eq('id', task.id);
      if (error) throw error;
      setTasks((prev) =>
        prev.map((item) =>
          item.id === task.id ? { ...item, status: nextStatus } : item
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui status.');
    }
  }

  async function handleDeleteTask(task: TaskItem) {
    setErrorMsg(null);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.from('tasks').delete().eq('id', task.id);
      if (error) throw error;
      setTasks((prev) => prev.filter((item) => item.id !== task.id));
      if (typeof window !== 'undefined') {
        localStorage.removeItem(`task_subtasks_${task.id}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus tugas.');
    }
  }

  async function handleRemindTask(task: TaskItem) {
    setErrorMsg(null);
    try {
      const msg = await scheduleTaskReminder(
        task.title,
        task.notes,
        task.due_date,
        5
      );
      setMessage(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat pengingat.');
    }
  }

  async function handleCopyAiResponse(log: AiLogItem) {
    try {
      await navigator.clipboard.writeText(log.response);
      setCopiedLogId(log.id);
      setTimeout(() => setCopiedLogId((prev) => (prev === log.id ? null : prev)), 2000);
    } catch {
      setErrorMsg('Gagal menyalin teks jawaban.');
    }
  }

  async function handleDeleteAiLog(log: AiLogItem) {
    setErrorMsg(null);
    if (log.id.startsWith('local_')) {
      setAiLogs((prev) => prev.filter((item) => item.id !== log.id));
      return;
    }

    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.from('ai_logs').delete().eq('id', log.id);
      if (error) throw error;
      setAiLogs((prev) => prev.filter((item) => item.id !== log.id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus riwayat AI.');
    }
  }

  // Kirim file ke /api/parse-file (mendukung .pdf, .docx, .txt, .md, .csv, .json)
  async function handleSelectAiFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setMessage(`Membaca file "${file.name}"...`);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/parse-file', {
        method: 'POST',
        body: formData,
      });

      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error ?? 'Gagal membaca isi file.');

      setAiFileName(payload.fileName);
      setAiFileContent(payload.content);
      if (!aiPrompt.trim()) {
        setAiPrompt(
          'Tolong analisis, rangkum poin penting, dan buatkan langkah pengerjaan dari file ini.'
        );
      }
      setMessage(`File "${payload.fileName}" siap dianalisis oleh AI.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca file.');
      setMessage(null);
    } finally {
      e.target.value = '';
    }
  }

  async function sendPromptToAi(customPrompt: string) {
    if (!user || !selectedWorkspaceId) return;
    const cleanPrompt =
      customPrompt.trim() || (aiFileContent ? 'Analisis dan rangkum file ini.' : '');
    if (!cleanPrompt && !aiFileContent) return;

    setErrorMsg(null);
    setMessage(null);
    setAiAsking(true);

    try {
      const activeWs = workspaces.find((w) => w.id === selectedWorkspaceId);
      const res = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
          workspaceName: activeWs?.name ?? 'Workspace',
          tasks: tasks.map((t) => ({
            title: t.title,
            priority: t.priority,
            notes: t.notes,
          })),
          fileName: aiFileName,
          fileContent: aiFileContent,
          useSearch: aiUseSearch,
        }),
      });

      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error ?? 'Gagal mendapatkan jawaban AI.');

      const replyText =
        typeof payload?.reply === 'string' ? payload.reply : 'Tidak ada jawaban.';

      const supabase = getSupabaseBrowserClient();
      const { data: savedLog, error: logError } = await supabase
        .from('ai_logs')
        .insert({
          workspace_id: selectedWorkspaceId,
          user_id: user.id,
          prompt: aiFileName ? `[File: ${aiFileName}] ${cleanPrompt}` : cleanPrompt,
          response: replyText,
        })
        .select('id, workspace_id, prompt, response, created_at')
        .single();

      if (logError) {
        setAiLogs((prev) => [
          {
            id: `local_${Date.now()}`,
            workspace_id: selectedWorkspaceId,
            prompt: aiFileName ? `[File: ${aiFileName}] ${cleanPrompt}` : cleanPrompt,
            response: replyText,
            created_at: new Date().toISOString(),
          },
          ...prev,
        ]);
      } else {
        setAiLogs((prev) => [savedLog as AiLogItem, ...prev]);
      }

      setAiPrompt('');
      setAiFileName('');
      setAiFileContent('');
      setMessage('Jawaban AI diterima.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses AI.');
    } finally {
      setAiAsking(false);
    }
  }

  async function handleAskAi(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await sendPromptToAi(aiPrompt);
  }

  function handleDailyBriefing() {
    const activeCount = tasks.filter((t) => t.status !== 'done').length;
    const prompt = `Buatkan Briefing Hari Ini yang singkat, jelas, dan memotivasi berdasarkan data saya: ${activeCount} tugas Planner aktif, ${academicDone}/${academicTotal} tugas kuliah selesai, dan rata-rata progres proyek organisasi ${orgAvgProgress}%. Sarankan 3 fokus utama hari ini.`;
    sendPromptToAi(prompt);
  }

  if (loading) {
    return (
      <main
        className="min-h-screen flex items-center justify-center text-sm"
        style={{ background: 'var(--bg)', color: 'var(--text-muted)' }}
      >
        Memuat Personal AI Hub...
      </main>
    );
  }

  if (!user) {
    return (
      <main
        className="min-h-screen flex items-center justify-center p-6"
        style={{ background: 'var(--bg)', color: 'var(--text)' }}
      >
        <div
          className="w-full max-w-md rounded-2xl p-8 space-y-6"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          <div className="space-y-2 text-center">
            <span
              className="inline-block text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full"
              style={{ background: 'var(--sidebar-bg)', color: 'var(--accent)' }}
            >
              Personal AI Hub
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight">
              {mode === 'login' ? 'Selamat Datang Kembali' : 'Buat Akun Baru'}
            </h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Workspace produktivitas pribadi terhubung dengan Supabase &amp; Gemini AI.
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="email" className="block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@contoh.com"
                className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="password" className="block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Kata sandi
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl px-4 py-2.5 text-sm font-bold cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
            >
              {submitting ? 'Memproses...' : mode === 'login' ? 'Masuk' : 'Daftar Akun'}
            </button>

            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login');
                setErrorMsg(null);
                setMessage(null);
              }}
              className="w-full text-xs underline cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              {mode === 'login'
                ? 'Belum punya akun? Daftar di sini'
                : 'Sudah punya akun? Masuk di sini'}
            </button>
          </form>

          {message && (
            <p className="rounded-xl p-3 text-xs" style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }}>
              {message}
            </p>
          )}
          {errorMsg && (
            <p className="rounded-xl p-3 text-xs" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
              {errorMsg}
            </p>
          )}
        </div>
      </main>
    );
  }

  const activeWorkspace = workspaces.find((w) => w.id === selectedWorkspaceId);

  // Perhitungan gabungan: Daily Planner + Academic Center + Organization Hub
  const plannerDone = tasks.filter((t) => t.status === 'done').length;
  const plannerPct = tasks.length ? Math.round((plannerDone / tasks.length) * 100) : 0;
  const academicPct = academicTotal ? Math.round((academicDone / academicTotal) * 100) : 0;

  const totalCombined = tasks.length + academicTotal + orgProjectCount;
  const doneCombined = plannerDone + academicDone + orgProjectDone;
  const todoCombined = totalCombined - doneCombined;
  const progressPct = totalCombined ? Math.round((doneCombined / totalCombined) * 100) : 0;

  const searchQuery = taskSearch.trim().toLowerCase();
  const filteredTasks = tasks
    .filter((t) => {
      const matchFilter =
        taskFilter === 'todo'
          ? t.status !== 'done'
          : taskFilter === 'done'
          ? t.status === 'done'
          : true;
      const matchSearch =
        !searchQuery ||
        t.title.toLowerCase().includes(searchQuery) ||
        (t.notes ?? '').toLowerCase().includes(searchQuery);
      return matchFilter && matchSearch;
    })
    .sort((a, b) => {
      if (taskSort === 'priority') {
        return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      }
      if (taskSort === 'deadline') {
        if (!a.due_date && !b.due_date) return 0;
        if (!a.due_date) return 1;
        if (!b.due_date) return -1;
        return new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  const firstPriorityTask =
    tasks.find((t) => t.status !== 'done' && t.priority === 'high') ??
    tasks.find((t) => t.status !== 'done');

  const navItems: { id: PageId; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { id: 'academic', label: 'Academic Center', Icon: GraduationCap },
    { id: 'files', label: 'Knowledge & Files', Icon: FolderOpen },
    { id: 'ideas', label: 'Idea Workspace', Icon: Lightbulb },
    { id: 'org', label: 'Organization Hub', Icon: Users },
    { id: 'planner', label: 'Daily Planner', Icon: ListTodo },
    { id: 'pomodoro', label: 'Focus Timer', Icon: Timer },
    { id: 'ai', label: 'AI Assistant', Icon: Sparkles },
    { id: 'settings', label: 'Pengaturan', Icon: Settings },
  ];

  const pageTitles: Record<PageId, string> = {
    dashboard: 'Ringkasan Produktivitas',
    academic: 'Academic Center',
    files: 'Knowledge & Files',
    ideas: 'Idea Workspace',
    org: 'Organization Hub',
    planner: 'Daily Planner & Daftar Tugas',
    pomodoro: 'Pomodoro Focus Timer',
    ai: 'Asisten AI (Gemini 3.5 Flash Lite)',
    settings: 'Pengaturan & Integrasi',
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      {/* BACKDROP GELAP SAAT MENU SAMPING HP TERBUKA */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* SIDEBAR HIJAU TUA (Drawer di HP, Tetap di Desktop) */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-64 shrink-0 flex flex-col justify-between p-4 gap-6 overflow-y-auto transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
        style={{ background: 'var(--sidebar-bg)', color: 'var(--sidebar-text)' }}
      >
        <div className="space-y-6">
          {/* Brand */}
          <div className="flex items-center justify-between gap-2 px-2 pt-1">
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
              >
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-white leading-tight">Personal AI Hub</div>
                <div className="text-[11px]" style={{ color: 'var(--accent)' }}>Next.js • Supabase</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="md:hidden text-white p-1.5 rounded-lg cursor-pointer"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Menu Navigasi */}
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-widest px-3 mb-2 opacity-60 font-bold">
              Workspace
            </div>
            {navItems.map(({ id, label, Icon }) => {
              const active = page === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setPage(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition text-left ${
                    id === 'ai' ? 'hidden md:flex' : 'flex'
                  }`}
                  style={
                    active
                      ? { background: 'var(--accent)', color: 'var(--accent-dark)' }
                      : { color: 'var(--sidebar-text)', background: 'transparent' }
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Daftar Workspace */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-3">
              <span className="text-[10px] uppercase tracking-widest opacity-60 font-bold">
                Ruang Kerja ({workspaces.length})
              </span>
              <button
                type="button"
                onClick={() => setShowNewWsForm((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                {showNewWsForm ? (
                  <>
                    <X className="w-3.5 h-3.5" /> Tutup
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" /> Baru
                  </>
                )}
              </button>
            </div>

            {showNewWsForm && (
              <form
                onSubmit={handleCreateWorkspace}
                className="p-3 rounded-xl space-y-2"
                style={{ background: 'var(--sidebar-surface)' }}
              >
                <input
                  type="text"
                  required
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  placeholder="Nama workspace..."
                  className="w-full rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                  style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.12)' }}
                />
                <input
                  type="text"
                  value={wsDescription}
                  onChange={(e) => setWsDescription(e.target.value)}
                  placeholder="Deskripsi (opsional)"
                  className="w-full rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                  style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.12)' }}
                />
                <button
                  type="submit"
                  disabled={wsSaving}
                  className="w-full rounded-lg py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
                >
                  {wsSaving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </form>
            )}

            {wsLoading ? (
              <p className="text-xs px-3 opacity-60">Memuat...</p>
            ) : (
              <ul className="space-y-1">
                {workspaces.map((ws) => {
                  const active = ws.id === selectedWorkspaceId;
                  return (
                    <li key={ws.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedWorkspaceId(ws.id);
                          setMobileMenuOpen(false);
                        }}
                        className="flex-1 text-left px-3 py-2 rounded-xl text-xs font-medium truncate cursor-pointer"
                        style={{
                          background: active ? 'var(--sidebar-surface)' : 'transparent',
                          color: active ? 'var(--accent)' : 'var(--sidebar-text)',
                        }}
                      >
                        {ws.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWorkspace(ws)}
                        className="p-1.5 rounded opacity-60 hover:opacity-100 cursor-pointer"
                        title="Hapus workspace"
                        aria-label="Hapus workspace"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Profil & Logout */}
        <div className="pt-3 space-y-2" style={{ borderTop: '1px solid rgba(255,255,255,0.1)' }}>
          <div className="flex items-center gap-2.5 px-2">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center font-extrabold text-xs shrink-0"
              style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
            >
              {(user.email ?? 'U').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{user.email}</div>
              <div className="text-[10px] opacity-60">Akun Aktif</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full rounded-xl py-2 text-xs font-semibold cursor-pointer"
            style={{ background: 'rgba(255,255,255,0.08)', color: '#fff' }}
          >
            Keluar (Logout)
          </button>
        </div>
      </aside>

      {/* KOLOM UTAMA */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* TOPBAR */}
        <header
          className="h-16 sticky top-0 z-20 flex items-center justify-between gap-3 px-4 md:px-5"
          style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer shrink-0"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
              aria-label="Buka menu lainnya"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-extrabold truncate">
                {activeWorkspace ? activeWorkspace.name : 'Personal AI Hub'}
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                {pageTitles[page]}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
              style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5" /> Dark
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" /> Light
                </>
              )}
            </button>
          </div>
        </header>

        {/* KONTEN (pb-24 di HP agar tidak tertutup bottom nav) */}
        <main className="flex-1 p-5 pb-24 md:p-7 md:pb-7 max-w-6xl w-full mx-auto space-y-5">
          {message && (
            <div
              className="rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2"
              style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }}
            >
              <span>{message}</span>
              <button
                type="button"
                onClick={() => setMessage(null)}
                className="p-0.5 cursor-pointer"
                aria-label="Tutup pesan"
              >
                <X className="w-4 h-4" />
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
                className="p-0.5 cursor-pointer"
                aria-label="Tutup pesan error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {page === 'pomodoro' ? (
            <PomodoroTimer tasks={tasks} />
          ) : page === 'academic' ? (
            <AcademicCenter />
          ) : page === 'files' ? (
            <KnowledgeFiles />
          ) : page === 'ideas' ? (
            <IdeaWorkspace onConvertToTask={handleConvertIdeaToTask} />
          ) : page === 'org' ? (
            <OrganizationHub />
          ) : page === 'settings' ? (
            <div className="space-y-5">
              <SettingsHub />
              <DataBackupCard />
            </div>
          ) : !activeWorkspace ? (
            <div
              className="rounded-2xl p-10 text-center space-y-3"
              style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
            >
              <h2 className="text-lg font-extrabold">Belum Ada Workspace Terpilih</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Buka menu samping lalu klik <strong>+ Baru</strong> untuk membuat workspace pertama.
              </p>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(true);
                  setShowNewWsForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
              >
                <Plus className="w-4 h-4" /> Buat Workspace Pertama
              </button>
            </div>
          ) : page === 'dashboard' ? (
            <>
              {/* Hero Card Hijau Tua */}
              <section
                className="rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4"
                style={{ background: 'var(--sidebar-bg)', color: '#fff', boxShadow: 'var(--shadow)' }}
              >
                <div className="space-y-1.5">
                  <span
                    className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                    style={{ background: 'rgba(180,241,5,0.2)', color: 'var(--accent)' }}
                  >
                    Fokus Utama
                  </span>
                  <h2 className="text-xl font-extrabold">
                    {firstPriorityTask ? firstPriorityTask.title : 'Semua tugas sudah beres!'}
                  </h2>
                  <p className="text-xs opacity-80">
                    {firstPriorityTask
                      ? `Prioritas: ${firstPriorityTask.priority} • ${todoCombined} tugas & proyek belum selesai.`
                      : 'Gunakan waktu luangmu untuk menambah tugas baru atau berdiskusi dengan AI.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPage('pomodoro')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer shrink-0"
                    style={{ background: 'rgba(255,255,255,0.12)', color: '#fff' }}
                  >
                    <Timer className="w-4 h-4" /> Fokus Sekarang
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage('ai')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer shrink-0"
                    style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
                  >
                    <Sparkles className="w-4 h-4" /> Tanya AI →
                  </button>
                </div>
              </section>

              {/* Kartu Statistik Gabungan */}
              <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Total Tugas',
                    value: totalCombined,
                    badge: `${tasks.length} Plan • ${academicTotal} Kuliah • ${orgProjectCount} Org`,
                    bg: 'var(--info-bg)',
                    col: 'var(--info)',
                  },
                  {
                    label: 'Belum Selesai',
                    value: todoCombined,
                    badge: 'Perlu dikerjakan',
                    bg: 'var(--warn-bg)',
                    col: 'var(--warn)',
                  },
                  {
                    label: 'Selesai',
                    value: doneCombined,
                    badge: `${progressPct}% tuntas`,
                    bg: 'var(--ok-bg)',
                    col: 'var(--ok)',
                  },
                  {
                    label: 'Riwayat AI',
                    value: aiLogs.length,
                    badge: 'Tersimpan di DB',
                    bg: 'var(--surface-2)',
                    col: 'var(--text-muted)',
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl p-4 space-y-2"
                    style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
                  >
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                      {stat.label}
                    </div>
                    <div className="text-3xl font-extrabold">{stat.value}</div>
                    <span
                      className="inline-block text-[11px] font-bold px-2 py-0.5 rounded-full"
                      style={{ background: stat.bg, color: stat.col }}
                    >
                      {stat.badge}
                    </span>
                  </div>
                ))}
              </section>

              {/* Progress Bar Beranimasi (Circular Gauge + Shimmer) */}
              <AnimatedProgressCard
                total={totalCombined}
                done={doneCombined}
                plannerPct={plannerPct}
                academicPct={academicPct}
                orgPct={orgAvgProgress}
              />
            </>
          ) : page === 'planner' ? (
            <div className="grid gap-5 lg:grid-cols-3">
              {/* Form Tugas */}
              <form
                onSubmit={handleCreateTask}
                className="rounded-2xl p-5 space-y-3 h-fit"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              >
                <h3 className="text-sm font-extrabold">Tambah Tugas Baru</h3>
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Judul tugas..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as 'low' | 'medium' | 'high')}
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                >
                  <option value="low">Prioritas Rendah</option>
                  <option value="medium">Prioritas Sedang</option>
                  <option value="high">Prioritas Tinggi</option>
                </select>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    Tenggat Waktu (opsional)
                  </label>
                  <input
                    type="datetime-local"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-xs outline-none"
                    style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                  />
                </div>
                <textarea
                  rows={3}
                  value={taskNotes}
                  onChange={(e) => setTaskNotes(e.target.value)}
                  placeholder="Catatan singkat (opsional)..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />
                <button
                  type="submit"
                  disabled={taskSaving}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
                >
                  {taskSaving ? (
                    'Menyimpan...'
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> Simpan Tugas
                    </>
                  )}
                </button>
              </form>

              {/* Daftar Tugas */}
              <div
                className="lg:col-span-2 rounded-2xl p-5 space-y-4"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold">Daftar Tugas ({filteredTasks.length})</h3>
                  <div className="flex gap-1.5">
                    {(['all', 'todo', 'done'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setTaskFilter(f)}
                        className="px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                        style={
                          taskFilter === f
                            ? { background: 'var(--sidebar-bg)', color: 'var(--accent)' }
                            : { background: 'var(--surface-2)', color: 'var(--text-muted)' }
                        }
                      >
                        {f === 'all' ? 'Semua' : f === 'todo' ? 'Aktif' : 'Selesai'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Kolom Pencarian & Dropdown Urutkan */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                    <input
                      type="text"
                      value={taskSearch}
                      onChange={(e) => setTaskSearch(e.target.value)}
                      placeholder="Cari judul atau catatan tugas..."
                      className="w-full rounded-xl pl-9 pr-3 py-2 text-xs outline-none"
                      style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                    />
                  </div>
                  <select
                    value={taskSort}
                    onChange={(e) =>
                      setTaskSort(e.target.value as 'newest' | 'deadline' | 'priority')
                    }
                    className="rounded-xl px-3 py-2 text-xs font-semibold outline-none shrink-0"
                    style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                  >
                    <option value="newest">Urut: Terbaru</option>
                    <option value="deadline">Urut: Deadline Terdekat</option>
                    <option value="priority">Urut: Prioritas Tertinggi</option>
                  </select>
                </div>

                {tasksLoading ? (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Memuat tugas...</p>
                ) : filteredTasks.length === 0 ? (
                  <p className="text-xs text-center py-8" style={{ color: 'var(--text-muted)' }}>
                    Belum ada tugas pada filter/pencarian ini.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {filteredTasks.map((t) => {
                      const isOverdue =
                        t.status !== 'done' &&
                        Boolean(t.due_date) &&
                        new Date(t.due_date as string).getTime() < Date.now();
                      const formattedDue = t.due_date
                        ? new Date(t.due_date).toLocaleString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : null;
                      const taskSubtasks = subtasksMap[t.id] ?? [];
                      const doneSubCount = taskSubtasks.filter((s) => s.done).length;
                      const isSubOpen = openSubtaskTaskId === t.id;

                      if (editingTaskId === t.id) {
                        return (
                          <li
                            key={t.id}
                            className="rounded-xl p-4"
                            style={{ background: 'var(--surface-2)', border: '1px solid var(--accent)' }}
                          >
                            <form onSubmit={handleSaveEditTask} className="space-y-2.5">
                              <input
                                type="text"
                                required
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="w-full rounded-lg px-3 py-1.5 text-xs font-semibold outline-none"
                                style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                              />
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <select
                                  value={editPriority}
                                  onChange={(e) =>
                                    setEditPriority(e.target.value as 'low' | 'medium' | 'high')
                                  }
                                  className="rounded-lg px-2.5 py-1.5 text-xs outline-none"
                                  style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                                >
                                  <option value="low">Prioritas Rendah</option>
                                  <option value="medium">Prioritas Sedang</option>
                                  <option value="high">Prioritas Tinggi</option>
                                </select>
                                <input
                                  type="datetime-local"
                                  value={editDueDate}
                                  onChange={(e) => setEditDueDate(e.target.value)}
                                  className="rounded-lg px-2.5 py-1.5 text-xs outline-none"
                                  style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                                />
                              </div>
                              <textarea
                                rows={2}
                                value={editNotes}
                                onChange={(e) => setEditNotes(e.target.value)}
                                placeholder="Catatan..."
                                className="w-full rounded-lg px-3 py-1.5 text-xs outline-none"
                                style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                              />
                              <div className="flex gap-2">
                                <button
                                  type="submit"
                                  disabled={editSaving}
                                  className="px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                                  style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
                                >
                                  {editSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingTaskId(null)}
                                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                                  style={{ background: 'var(--surface)', color: 'var(--text-muted)' }}
                                >
                                  Batal
                                </button>
                              </div>
                            </form>
                          </li>
                        );
                      }

                      return (
                        <li
                          key={t.id}
                          className="rounded-xl p-4 space-y-2.5"
                          style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div
                                className={`text-sm font-bold ${
                                  t.status === 'done' ? 'line-through opacity-55' : ''
                                }`}
                              >
                                {t.title}
                              </div>
                              {t.notes && (
                                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                  {t.notes}
                                </p>
                              )}
                              <div className="flex flex-wrap gap-1.5">
                                {formattedDue && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                                    style={
                                      isOverdue
                                        ? { background: 'var(--danger-bg)', color: 'var(--danger)' }
                                        : { background: 'var(--info-bg)', color: 'var(--info)' }
                                    }
                                  >
                                    <Clock className="w-3 h-3" />
                                    {isOverdue ? `Terlambat: ${formattedDue}` : `Deadline: ${formattedDue}`}
                                  </span>
                                )}
                                {taskSubtasks.length > 0 && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                                    style={{ background: 'var(--surface)', color: 'var(--text-muted)' }}
                                  >
                                    <CheckSquare className="w-3 h-3" />
                                    {doneSubCount}/{taskSubtasks.length} langkah
                                  </span>
                                )}
                              </div>
                            </div>
                            <span
                              className="text-[11px] font-bold px-2.5 py-0.5 rounded-full capitalize shrink-0"
                              style={
                                t.priority === 'high'
                                  ? { background: 'var(--danger-bg)', color: 'var(--danger)' }
                                  : t.priority === 'medium'
                                  ? { background: 'var(--warn-bg)', color: 'var(--warn)' }
                                  : { background: 'var(--info-bg)', color: 'var(--info)' }
                              }
                            >
                              {t.priority}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleTaskStatus(t)}
                              className="text-[11px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                              style={{ background: 'var(--ok-bg)', color: 'var(--ok)' }}
                            >
                              {t.status === 'done' ? 'Tandai Belum' : 'Tandai Selesai'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setOpenSubtaskTaskId(isSubOpen ? null : t.id)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                              style={{ background: 'var(--surface)', color: 'var(--text)' }}
                            >
                              <CheckSquare className="w-3 h-3" />
                              Checklist
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditTask(t)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                              style={{ background: 'var(--surface)', color: 'var(--text)' }}
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemindTask(t)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                              style={{ background: 'var(--info-bg)', color: 'var(--info)' }}
                            >
                              <Bell className="w-3 h-3" /> Ingatkan
                            </button>
                            <button
                              type="button"
                              onClick={() => openInGoogleCalendar(t.title, t.notes, t.due_date)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                              style={{ background: 'var(--warn-bg)', color: 'var(--warn)' }}
                            >
                              <CalendarPlus className="w-3 h-3" /> Kalender
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(t)}
                              className="text-[11px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                              style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}
                            >
                              Hapus
                            </button>
                          </div>

                          {/* Panel Sub-Tugas (Checklist Kecil) */}
                          {isSubOpen && (
                            <div
                              className="pt-2.5 space-y-2"
                              style={{ borderTop: '1px solid var(--border)' }}
                            >
                              {taskSubtasks.map((s) => (
                                <div
                                  key={s.id}
                                  className="flex items-center justify-between gap-2 text-xs"
                                >
                                  <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={s.done}
                                      onChange={() => handleToggleSubtask(t.id, s.id)}
                                      className="rounded cursor-pointer"
                                    />
                                    <span
                                      className={`truncate ${
                                        s.done ? 'line-through opacity-55' : ''
                                      }`}
                                    >
                                      {s.text}
                                    </span>
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSubtask(t.id, s.id)}
                                    className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                                    aria-label="Hapus langkah"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={newSubtaskText}
                                  onChange={(e) => setNewSubtaskText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddSubtask(t.id);
                                    }
                                  }}
                                  placeholder="Tambah langkah kecil..."
                                  className="flex-1 rounded-lg px-2.5 py-1.5 text-xs outline-none"
                                  style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddSubtask(t.id)}
                                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer"
                                  style={{ background: 'var(--sidebar-bg)', color: 'var(--accent)' }}
                                >
                                  + Tambah
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-5">
              {/* Form AI */}
              <form
                onSubmit={handleAskAi}
                className="lg:col-span-2 rounded-2xl p-5 space-y-4 h-fit"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold">Asisten AI</h3>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      AI membaca daftar tugas, file lampiran (PDF/DOCX/teks), serta riset Google jika diaktifkan.
                    </p>
                  </div>
                </div>

                {/* Tombol Briefing Hari Ini */}
                <button
                  type="button"
                  disabled={aiAsking}
                  onClick={handleDailyBriefing}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--sidebar-bg)', color: 'var(--accent)' }}
                >
                  <Sparkles className="w-3.5 h-3.5" /> Briefing Hari Ini
                </button>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    Prompt cepat:
                  </div>
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setAiPrompt(q)}
                      className="w-full text-left text-[11px] rounded-xl px-3 py-2 cursor-pointer"
                      style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                    >
                      {q}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={4}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Tulis pertanyaanmu di sini..."
                  className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                  style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                />

                {/* Lampiran File Tugas & Toggle Riset Google */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
                      style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                    >
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>Upload File Tugas</span>
                      <input
                        type="file"
                        accept=".pdf,.docx,.txt,.md,.csv,.json"
                        className="hidden"
                        onChange={handleSelectAiFile}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setAiUseSearch((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition"
                      style={
                        aiUseSearch
                          ? { background: 'var(--sidebar-bg)', color: 'var(--accent)' }
                          : { background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text-muted)' }
                      }
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>{aiUseSearch ? 'Riset Google: ON' : 'Riset Google: OFF'}</span>
                    </button>
                  </div>

                  {aiFileName && (
                    <div
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[11px] font-semibold"
                      style={{ background: 'var(--info-bg)', color: 'var(--info)' }}
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Tugas dari File: {aiFileName}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAiFileName('');
                          setAiFileContent('');
                        }}
                        className="p-0.5 cursor-pointer shrink-0"
                        aria-label="Hapus file"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={aiAsking}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  style={{ background: 'var(--accent)', color: 'var(--accent-dark)' }}
                >
                  {aiAsking ? (
                    'Meminta jawaban AI...'
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" /> Kirim ke AI
                    </>
                  )}
                </button>
              </form>

              {/* Riwayat AI */}
              <div
                className="lg:col-span-3 rounded-2xl p-5 space-y-3"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)' }}
              >
                <h3 className="text-sm font-extrabold">Riwayat Percakapan ({aiLogs.length})</h3>
                {aiLogsLoading ? (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Memuat riwayat...</p>
                ) : aiLogs.length === 0 ? (
                  <p className="text-xs text-center py-8" style={{ color: 'var(--text-muted)' }}>
                    Belum ada percakapan AI.
                  </p>
                ) : (
                  <ul className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                    {aiLogs.map((log) => (
                      <li
                        key={log.id}
                        className="rounded-xl p-4 space-y-2"
                        style={{ background: 'var(--surface-2)', border: '1px solid var(--border)' }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-xs font-extrabold">Kamu: {log.prompt}</div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyAiResponse(log)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg cursor-pointer"
                              style={{ background: 'var(--info-bg)', color: 'var(--info)' }}
                            >
                              {copiedLogId === log.id ? (
                                <>
                                  <Check className="w-3 h-3" /> Tersalin
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" /> Salin
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAiLog(log)}
                              className="text-[11px] font-bold px-2 py-0.5 rounded-lg cursor-pointer"
                              style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                        <div
                          className="text-xs whitespace-pre-line leading-relaxed pt-2"
                          style={{ borderTop: '1px solid var(--border)', color: 'var(--text)' }}
                        >
                          {log.response}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* BOTTOM NAVIGATION BAR (Khusus Layar HP dengan Tombol Tengah AI) */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-20 grid grid-cols-5 h-16 px-2 items-center"
        style={{
          background: 'var(--sidebar-bg)',
          borderTop: '1px solid rgba(255,255,255,0.12)',
        }}
        aria-label="Navigasi utama mobile"
      >
        {/* 1. Dashboard */}
        <button
          type="button"
          onClick={() => setPage('dashboard')}
          className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl cursor-pointer transition"
          style={{
            color: page === 'dashboard' ? 'var(--accent)' : 'rgba(255,255,255,0.7)',
          }}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px] font-bold">Dashboard</span>
        </button>

        {/* 2. Academic */}
        <button
          type="button"
          onClick={() => setPage('academic')}
          className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl cursor-pointer transition"
          style={{
            color: page === 'academic' ? 'var(--accent)' : 'rgba(255,255,255,0.7)',
          }}
        >
          <GraduationCap className="w-5 h-5" />
          <span className="text-[10px] font-bold">Academic</span>
        </button>

        {/* 3. TENGAH: Ikon AI */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => setPage('ai')}
            aria-label="Buka AI Assistant"
            className="-mt-6 w-14 h-14 rounded-2xl flex items-center justify-center cursor-pointer shadow-lg transition active:scale-95"
            style={{
              background: 'var(--accent)',
              color: 'var(--accent-dark)',
              border: '4px solid var(--sidebar-bg)',
            }}
          >
            <Sparkles className="w-6 h-6" />
          </button>
        </div>

        {/* 4. Planner */}
        <button
          type="button"
          onClick={() => setPage('planner')}
          className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl cursor-pointer transition"
          style={{
            color: page === 'planner' ? 'var(--accent)' : 'rgba(255,255,255,0.7)',
          }}
        >
          <ListTodo className="w-5 h-5" />
          <span className="text-[10px] font-bold">Planner</span>
        </button>

        {/* 5. Menu Lainnya (buka drawer samping) */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl cursor-pointer transition"
          style={{
            color: ['files', 'ideas', 'org', 'pomodoro', 'settings'].includes(page)
              ? 'var(--accent)'
              : 'rgba(255,255,255,0.7)',
          }}
        >
          <MoreHorizontal className="w-5 h-5" />
          <span className="text-[10px] font-bold">Lainnya</span>
        </button>
      </nav>
    </div>
  );
}